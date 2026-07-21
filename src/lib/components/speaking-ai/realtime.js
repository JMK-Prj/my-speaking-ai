import {
	ENGLISH_TUTOR_INSTRUCTIONS,
	REALTIME_MODEL,
	REALTIME_VOICE
} from './config.js';

export function buildRealtimeSessionConfig() {
	return {
		type: 'realtime',
		model: REALTIME_MODEL,
		instructions: ENGLISH_TUTOR_INSTRUCTIONS,
		audio: {
			input: {
				transcription: {
					model: 'gpt-4o-mini-transcribe'
				},
				turn_detection: {
					type: 'semantic_vad',
					eagerness: 'medium',
					create_response: true,
					interrupt_response: true
				}
			},
			output: {
				voice: REALTIME_VOICE
			}
		}
	};
}

export function buildRealtimeMultipartBody({ sdp, session }) {
	const boundary = `openai-realtime-${crypto.randomUUID()}`;
	const sessionJson = JSON.stringify(session);
	const body = [
		`--${boundary}`,
		'Content-Disposition: form-data; name="sdp"',
		'Content-Type: application/sdp',
		'',
		sdp,
		`--${boundary}`,
		'Content-Disposition: form-data; name="session"',
		'Content-Type: application/json',
		'',
		sessionJson,
		`--${boundary}--`,
		''
	].join('\r\n');

	return { boundary, body };
}

export function parseRealtimeAnswer(result) {
	if (result.contentType.includes('application/json')) {
		const payload = result.bodyJson;
		const answer = payload.sdp || payload.answer?.sdp || payload.answer;

		if (typeof answer === 'string') {
			return answer;
		}

		throw new Error('OpenAI Realtime 응답에서 SDP answer를 찾지 못했습니다.');
	}

	return result.bodyText;
}

export function summarizeSdp(sdp = '') {
	const lines = sdp.split('\n').map((line) => line.trim()).filter(Boolean);
	const candidateLines = lines.filter((line) => line.startsWith('a=candidate'));

	return {
		lineCount: lines.length,
		hasAudio: lines.some((line) => line.startsWith('m=audio')),
		hasDataChannel: lines.some((line) => line.startsWith('m=application')),
		hasIceUfrag: lines.some((line) => line.startsWith('a=ice-ufrag')),
		hasFingerprint: lines.some((line) => line.startsWith('a=fingerprint')),
		candidateCount: candidateLines.length,
		hasEndOfCandidates: lines.some((line) => line.startsWith('a=end-of-candidates')),
		firstLines: lines.slice(0, 8)
	};
}

export function summarizeSessionConfig(config) {
	return {
		type: config.type,
		model: config.model,
		voice: config.audio?.output?.voice,
		transcriptionModel: config.audio?.input?.transcription?.model,
		turnDetection: config.audio?.input?.turn_detection,
		instructionsLength: config.instructions?.trim().length || 0
	};
}

export function waitForIceGatheringComplete(peerConnection, { timeoutMs = 5000, onDebug = () => {} } = {}) {
	if (!peerConnection || peerConnection.iceGatheringState === 'complete') {
		return Promise.resolve();
	}

	onDebug('info', 'Waiting for ICE candidates', {
		iceGatheringState: peerConnection.iceGatheringState,
		timeoutMs
	});

	return new Promise((resolve) => {
		let settled = false;
		let timer = 0;

		const finish = (reason) => {
			if (settled) return;

			settled = true;
			window.clearTimeout(timer);
			peerConnection.removeEventListener('icegatheringstatechange', handleStateChange);
			onDebug(reason === 'timeout' ? 'warn' : 'success', 'ICE gathering wait finished', {
				reason,
				iceGatheringState: peerConnection.iceGatheringState,
				sdp: summarizeSdp(peerConnection.localDescription?.sdp || '')
			});
			resolve();
		};

		const handleStateChange = () => {
			if (peerConnection.iceGatheringState === 'complete') {
				finish('complete');
			}
		};

		timer = window.setTimeout(() => finish('timeout'), timeoutMs);
		peerConnection.addEventListener('icegatheringstatechange', handleStateChange);
	});
}
