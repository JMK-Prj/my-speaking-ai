import { json } from '@sveltejs/kit';
import {
	SUPABASE_ACCESS_COOKIE,
	clearAuthCookies,
	signOutSupabase
} from '$lib/server/supabase.js';

export async function POST({ cookies }) {
	const accessToken = cookies.get(SUPABASE_ACCESS_COOKIE);

	await signOutSupabase(accessToken);
	clearAuthCookies(cookies);

	return json({
		ok: true,
		authenticated: false
	});
}
