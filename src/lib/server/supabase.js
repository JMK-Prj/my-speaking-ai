import { env } from '$env/dynamic/private';

export const SUPABASE_ACCESS_COOKIE = 'my_speaking_ai_access_token';
export const SUPABASE_REFRESH_COOKIE = 'my_speaking_ai_refresh_token';

const DEFAULT_REFRESH_MAX_AGE = 60 * 60 * 24 * 30;

export function getSupabaseConfig() {
	const rawUrl = env.SUPABASE_DB_URL?.trim();
	const key = env.SUPABASE_DB_PUBLIC_KEY?.trim();

	if (!rawUrl || !key) {
		return {
			error: 'SUPABASE_DB_URL and SUPABASE_DB_PUBLIC_KEY must be set in .env.'
		};
	}

	if (!/^https?:\/\//i.test(rawUrl)) {
		return {
			error:
				'SUPABASE_DB_URL must be the Supabase project API URL, for example https://your-project.supabase.co. A postgres:// connection string cannot be used with SUPABASE_DB_PUBLIC_KEY.'
		};
	}

	return {
		url: rawUrl.replace(/\/+$/, ''),
		key
	};
}

export async function supabaseRestRequest({ path, method = 'GET', body, token, extraHeaders = {} }) {
	const config = getSupabaseConfig();

	if (config.error) {
		return {
			ok: false,
			status: 500,
			statusText: 'Missing Supabase configuration',
			body: { error: config.error }
		};
	}

	return supabaseRequest({
		url: `${config.url}${path}`,
		key: config.key,
		token,
		options: {
			method,
			headers: extraHeaders,
			body: body ? JSON.stringify(body) : undefined
		}
	});
}

export async function supabaseRequest({ url, key, token, options = {} }) {
	let response;

	try {
		response = await fetch(url, {
			...options,
			headers: {
				apikey: key,
				Authorization: `Bearer ${token || key}`,
				...(options.body ? { 'Content-Type': 'application/json' } : {}),
				...options.headers
			}
		});
	} catch (error) {
		return {
			ok: false,
			status: 502,
			statusText: 'Network Error',
			body: {
				error: getErrorMessage(error)
			}
		};
	}

	return {
		ok: response.ok,
		status: response.status,
		statusText: response.statusText,
		body: await readBody(response)
	};
}

export async function signUpWithPassword({ email, password }) {
	return supabaseRestRequest({
		path: '/auth/v1/signup',
		method: 'POST',
		body: { email, password }
	});
}

export async function signInWithPassword({ email, password }) {
	return supabaseRestRequest({
		path: '/auth/v1/token?grant_type=password',
		method: 'POST',
		body: { email, password }
	});
}

export async function getSupabaseUser(accessToken) {
	if (!accessToken) {
		return {
			ok: false,
			status: 401,
			statusText: 'Unauthorized',
			body: { error: 'No access token is set.' }
		};
	}

	return supabaseRestRequest({
		path: '/auth/v1/user',
		token: accessToken
	});
}

export async function refreshSupabaseSession(refreshToken) {
	if (!refreshToken) {
		return {
			ok: false,
			status: 401,
			statusText: 'Unauthorized',
			body: { error: 'No refresh token is set.' }
		};
	}

	return supabaseRestRequest({
		path: '/auth/v1/token?grant_type=refresh_token',
		method: 'POST',
		body: { refresh_token: refreshToken }
	});
}

export async function signOutSupabase(accessToken) {
	if (!accessToken) {
		return {
			ok: true,
			status: 204,
			statusText: 'No active access token',
			body: null
		};
	}

	return supabaseRestRequest({
		path: '/auth/v1/logout',
		method: 'POST',
		token: accessToken
	});
}

export async function resolveCurrentUser(cookies) {
	const accessToken = cookies.get(SUPABASE_ACCESS_COOKIE);
	const refreshToken = cookies.get(SUPABASE_REFRESH_COOKIE);

	if (!accessToken && !refreshToken) {
		return { user: null, session: null };
	}

	const userResponse = await getSupabaseUser(accessToken);

	if (userResponse.ok) {
		return {
			user: normalizeUser(userResponse.body),
			session: { accessToken, refreshToken }
		};
	}

	if (!refreshToken) {
		clearAuthCookies(cookies);
		return { user: null, session: null };
	}

	const refreshResponse = await refreshSupabaseSession(refreshToken);

	const refreshedSession = extractAuthSession(refreshResponse.body);

	if (!refreshResponse.ok || !refreshedSession?.access_token) {
		clearAuthCookies(cookies);
		return { user: null, session: null };
	}

	setAuthCookies(cookies, refreshedSession);

	return {
		user: normalizeUser(refreshedSession.user),
		session: {
			accessToken: refreshedSession.access_token,
			refreshToken: refreshedSession.refresh_token || refreshToken
		}
	};
}

export function setAuthCookies(cookies, session) {
	if (!session?.access_token) return;

	const cookieOptions = {
		httpOnly: true,
		path: '/',
		sameSite: 'lax',
		secure: process.env.NODE_ENV === 'production'
	};

	cookies.set(SUPABASE_ACCESS_COOKIE, session.access_token, {
		...cookieOptions,
		maxAge: Number(session.expires_in || 3600)
	});

	if (session.refresh_token) {
		cookies.set(SUPABASE_REFRESH_COOKIE, session.refresh_token, {
			...cookieOptions,
			maxAge: DEFAULT_REFRESH_MAX_AGE
		});
	}
}

export function clearAuthCookies(cookies) {
	const cookieOptions = {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: process.env.NODE_ENV === 'production'
	};

	cookies.delete(SUPABASE_ACCESS_COOKIE, cookieOptions);
	cookies.delete(SUPABASE_REFRESH_COOKIE, cookieOptions);
}

export function normalizeAuthError(response) {
	const body = response?.body;
	const message =
		body?.msg ||
		body?.message ||
		body?.error_description ||
		body?.error ||
		`${response?.status || 500} ${response?.statusText || 'Supabase request failed'}`;

	return typeof message === 'string' ? message : JSON.stringify(message);
}

export function extractAuthSession(body) {
	if (!body) return null;

	if (body.access_token) {
		return body;
	}

	if (body.session?.access_token) {
		return {
			...body.session,
			user: body.user || body.session.user || null
		};
	}

	return null;
}

export function normalizeUser(user) {
	if (!user) return null;

	return {
		id: user.id,
		email: user.email,
		created_at: user.created_at || null,
		last_sign_in_at: user.last_sign_in_at || null,
		email_confirmed_at: user.email_confirmed_at || null
	};
}

async function readBody(response) {
	const text = await response.text();

	if (!text) return null;

	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
}

function getErrorMessage(error) {
	return error instanceof Error ? error.message : 'Unknown error';
}
