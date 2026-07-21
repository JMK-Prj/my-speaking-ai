import { env } from '$env/dynamic/private';
import { json } from '@sveltejs/kit';
import { resolveCurrentUser } from '$lib/server/supabase.js';

const DEFAULT_MODEL = 'gpt-realtime-2.1';
const DEFAULT_TRANSCRIPTION_MODEL = 'gpt-4o-mini-transcribe';
const DEFAULT_VOICE = 'alloy';

const DEFAULT_INSTRUCTIONS = `
You are a warm, patient English conversation tutor.
Hold a natural spoken conversation in English.
Keep responses short enough for speaking practice.
When the learner makes a meaningful mistake, briefly model the corrected sentence and continue the conversation.
Ask one friendly follow-up question at a time.
If the learner seems stuck, give a small hint in simple Korean, then return to English.
`;

export async function POST({ request, cookies }) {
	const { user } = await resolveCurrentUser(cookies);

	if (!user) {
		return json(
			{
				error: 'Login is required before starting a realtime conversation.'
			},
			{ status: 401 }
		);
	}

	const apiKey = env.OPENAI_API_KEY;

	if (!apiKey) {
		return json(
			{
				error: 'OPENAI_API_KEY가 설정되어 있지 않습니다. 프로젝트 루트의 .env 파일에 키를 추가해 주세요.'
			},
			{ status: 500 }
		);
	}

	const payload = await request.json().catch(() => ({}));

	const model = payload.model || env.OPENAI_REALTIME_MODEL || DEFAULT_MODEL;
	const voice = payload.voice || env.OPENAI_REALTIME_VOICE || DEFAULT_VOICE;
	const transcriptionModel =
		payload.transcriptionModel || env.OPENAI_TRANSCRIPTION_MODEL || DEFAULT_TRANSCRIPTION_MODEL;
	const instructions = payload.instructions || env.OPENAI_REALTIME_INSTRUCTIONS || DEFAULT_INSTRUCTIONS;

	let response;

	try {
		response = await fetch('https://api.openai.com/v1/realtime/client_secrets', {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${apiKey}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				session: {
					type: 'realtime',
					model,
					instructions,
					audio: {
						input: {
							transcription: {
								model: transcriptionModel
							},
							turn_detection: {
								type: 'semantic_vad',
								eagerness: 'medium',
								create_response: true,
								interrupt_response: true
							}
						},
						output: {
							voice
						}
					}
				}
			})
		});
	} catch (error) {
		return json(
			{
				error: 'OpenAI Realtime client secret 요청 중 네트워크 오류가 발생했습니다.',
				upstream_network_error: getErrorMessage(error),
				model,
				voice,
				transcription_model: transcriptionModel
			},
			{ status: 502 }
		);
	}

	const responseText = await response.text();
	const data = parseMaybeJson(responseText) || {};

	if (!response.ok) {
		return json(
			{
				error:
					data.error?.message ||
					'OpenAI Realtime client secret을 발급하지 못했습니다. API 키와 모델 접근 권한을 확인해 주세요.',
				upstream_status: response.status,
				upstream_status_text: response.statusText,
				upstream_request_id: response.headers.get('x-request-id') || response.headers.get('openai-request-id'),
				upstream_error: data.error || responseText
			},
			{ status: response.status }
		);
	}

	const clientSecret = data.value || data.client_secret?.value;

	if (!clientSecret) {
		return json(
			{
				error: 'OpenAI 응답에서 client secret을 찾지 못했습니다.'
			},
			{ status: 502 }
		);
	}

	return json({
		client_secret: clientSecret,
		expires_at: data.expires_at || data.client_secret?.expires_at || null,
		model,
		voice,
		transcription_model: transcriptionModel
	});
}

function parseMaybeJson(text) {
	if (!text) return null;

	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

function getErrorMessage(error) {
	return error instanceof Error ? error.message : '알 수 없는 오류';
}
