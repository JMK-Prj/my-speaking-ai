import { json } from '@sveltejs/kit';
import {
	extractAuthSession,
	normalizeAuthError,
	normalizeUser,
	setAuthCookies,
	signUpWithPassword
} from '$lib/server/supabase.js';

export async function POST({ request, cookies }) {
	const payload = await request.json().catch(() => ({}));
	const validationError = validateCredentials(payload);

	if (validationError) {
		return json({ ok: false, error: validationError }, { status: 400 });
	}

	const response = await signUpWithPassword({
		email: payload.email.trim(),
		password: payload.password
	});

	if (!response.ok) {
		return json(
			{
				ok: false,
				error: normalizeAuthError(response)
			},
			{ status: response.status }
		);
	}

	const session = extractAuthSession(response.body);

	if (session?.access_token) {
		setAuthCookies(cookies, session);
	}

	return json({
		ok: true,
		authenticated: Boolean(session?.access_token),
		user: normalizeUser(session?.user || response.body?.user || response.body),
		message: session?.access_token
			? 'Signup succeeded and you are signed in.'
			: 'Signup succeeded. Check your email if confirmation is required.'
	});
}

function validateCredentials(payload) {
	const email = typeof payload.email === 'string' ? payload.email.trim() : '';
	const password = typeof payload.password === 'string' ? payload.password : '';

	if (!email || !email.includes('@')) {
		return 'Enter a valid email address.';
	}

	if (password.length < 6) {
		return 'Password must be at least 6 characters.';
	}

	return '';
}
