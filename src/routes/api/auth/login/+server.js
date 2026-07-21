import { json } from '@sveltejs/kit';
import {
	extractAuthSession,
	normalizeAuthError,
	normalizeUser,
	setAuthCookies,
	signInWithPassword
} from '$lib/server/supabase.js';

export async function POST({ request, cookies }) {
	const payload = await request.json().catch(() => ({}));
	const validationError = validateCredentials(payload);

	if (validationError) {
		return json({ ok: false, error: validationError }, { status: 400 });
	}

	const response = await signInWithPassword({
		email: payload.email.trim(),
		password: payload.password
	});

	const session = extractAuthSession(response.body);

	if (!response.ok || !session?.access_token) {
		return json(
			{
				ok: false,
				error: normalizeAuthError(response)
			},
			{ status: response.status }
		);
	}

	setAuthCookies(cookies, session);

	return json({
		ok: true,
		authenticated: true,
		user: normalizeUser(session.user),
		expires_at: session.expires_at || null
	});
}

function validateCredentials(payload) {
	const email = typeof payload.email === 'string' ? payload.email.trim() : '';
	const password = typeof payload.password === 'string' ? payload.password : '';

	if (!email || !email.includes('@')) {
		return 'Enter a valid email address.';
	}

	if (!password) {
		return 'Enter your password.';
	}

	return '';
}
