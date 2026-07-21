import { redirect } from '@sveltejs/kit';
import { resolveCurrentUser } from '$lib/server/supabase.js';

export async function load({ cookies }) {
	const { user } = await resolveCurrentUser(cookies);

	if (!user) {
		redirect(303, '/auth?next=/account');
	}

	return { user };
}
