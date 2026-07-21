import { json } from '@sveltejs/kit';
import { resolveCurrentUser } from '$lib/server/supabase.js';

export async function GET({ cookies }) {
	const { user } = await resolveCurrentUser(cookies);

	return json({
		ok: true,
		authenticated: Boolean(user),
		user
	});
}
