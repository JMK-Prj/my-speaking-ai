import { json } from '@sveltejs/kit';
import { getSupabaseConfig, supabaseRequest } from '$lib/server/supabase.js';

const TABLE_NAME = 'supabase_connection_tests';
const SELECT_COLUMNS = 'id,note,client_user_agent,created_at';
const MAX_NOTE_LENGTH = 240;

export async function GET() {
	const config = getSupabaseConfig();

	if (config.error) {
		return json({ ok: false, error: config.error }, { status: 500 });
	}

	const params = new URLSearchParams({
		select: SELECT_COLUMNS,
		order: 'created_at.desc',
		limit: '20'
	});

	return requestSupabase({
		url: `${config.url}/rest/v1/${TABLE_NAME}?${params}`,
		key: config.key,
		action: 'select rows'
	});
}

export async function POST({ request }) {
	const config = getSupabaseConfig();

	if (config.error) {
		return json({ ok: false, error: config.error }, { status: 500 });
	}

	const payload = await request.json().catch(() => ({}));
	const note = normalizeNote(payload.note);

	return requestSupabase({
		url: `${config.url}/rest/v1/${TABLE_NAME}`,
		key: config.key,
		action: 'insert row',
		options: {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Prefer: 'return=representation'
			},
			body: JSON.stringify({
				note,
				client_user_agent: request.headers.get('user-agent') || null
			})
		}
	});
}

async function requestSupabase({ url, key, action, options = {} }) {
	const response = await supabaseRequest({ url, key, options });
	const body = response.body;

	if (!response.ok) {
		return json(
			{
				ok: false,
				error: `Supabase ${action} request returned ${response.status}.`,
				upstream_status: response.status,
				upstream_status_text: response.statusText,
				upstream_response: body
			},
			{ status: response.status }
		);
	}

	return json({
		ok: true,
		action,
		rows: Array.isArray(body) ? body : body ? [body] : []
	});
}

function normalizeNote(value) {
	const text = typeof value === 'string' ? value.trim() : '';
	return (text || `SvelteKit Supabase test ${new Date().toISOString()}`).slice(0, MAX_NOTE_LENGTH);
}
