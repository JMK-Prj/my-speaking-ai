export function getSupportedMimeType() {
	const candidates = [
		'audio/webm;codecs=opus',
		'audio/webm',
		'audio/ogg;codecs=opus',
		'audio/mp4'
	];

	return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

export function describeMicrophoneError(error) {
	if (error instanceof DOMException && error.name === 'NotAllowedError') {
		return '마이크 권한이 차단되어 있습니다. 브라우저 주소창의 권한 설정을 확인해 주세요.';
	}

	if (error instanceof DOMException && error.name === 'NotFoundError') {
		return '연결된 마이크를 찾을 수 없습니다.';
	}

	return '마이크를 시작하지 못했습니다. 입력 장치와 브라우저 권한을 확인해 주세요.';
}

export function isAudioFile(file) {
	return file.type.startsWith('audio/') || /\.(aac|aiff|flac|m4a|mp3|ogg|opus|wav|webm)$/i.test(file.name);
}

export function pickPreferredAudioDevice(devices = []) {
	const candidates = devices.filter((device) => !device?.kind || device.kind === 'audioinput');
	const preferredDevice = candidates.find((device) => {
		const label = device.label || '';
		if (/line|spdif|digital|speaker|headset/i.test(label)) {
			return false;
		}
		return /realtek/i.test(label);
	}) || candidates.find((device) => {
		const label = device.label || '';
		if (/line|spdif|digital|speaker|headset/i.test(label)) {
			return false;
		}
		return /default\s*-\s*마이크/i.test(label) || /communications\s*-\s*마이크/i.test(label);
	}) || candidates.find((device) => {
		const label = device.label || '';
		if (/line|spdif|digital|speaker|headset/i.test(label)) {
			return false;
		}
		return /마이크\(/i.test(label);
	});
	const fallbackDevice = candidates.find((device) => /default/i.test(device.label || '')) || candidates[0];

	return preferredDevice || fallbackDevice || null;
}

export async function requestMicrophoneStream(getUserMedia = getDefaultGetUserMedia(), preferredDeviceId = '') {
	if (typeof getUserMedia !== 'function') {
		throw new Error('이 브라우저에서는 마이크 입력을 사용할 수 없습니다.');
	}

	const resolvedDeviceId = preferredDeviceId || (await resolvePreferredAudioDevice())?.deviceId || '';
	const attempts = [
		{ audio: buildAudioConstraints(resolvedDeviceId, { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }) },
		{ audio: buildAudioConstraints(resolvedDeviceId, { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 }) },
		{ audio: true }
	];

	let lastError;

	for (const constraints of attempts) {
		try {
			const stream = await getUserMedia(constraints);

			if (!stream?.getAudioTracks?.().length) {
				throw new Error('마이크 스트림이 생성되지 않았습니다.');
			}

			return stream;
		} catch (error) {
			lastError = error;

			if (!shouldRetryMicrophoneError(error)) {
				throw error;
			}
		}
	}

	throw lastError || new Error('마이크를 시작하지 못했습니다.');
}

function getDefaultGetUserMedia() {
	return globalThis.navigator?.mediaDevices?.getUserMedia?.bind(globalThis.navigator.mediaDevices);
}

function buildAudioConstraints(deviceId, options = {}) {
	const constraints = { ...options };

	if (deviceId) {
		constraints.deviceId = { exact: deviceId };
	}

	return constraints;
}

async function resolvePreferredAudioDevice(preferredDeviceId = '') {
	if (preferredDeviceId) {
		return { deviceId: preferredDeviceId };
	}

	if (typeof globalThis.navigator?.mediaDevices?.enumerateDevices !== 'function') {
		return null;
	}

	try {
		const devices = await globalThis.navigator.mediaDevices.enumerateDevices();
		return pickPreferredAudioDevice(devices);
	} catch {
		return null;
	}
}

function shouldRetryMicrophoneError(error) {
	return Boolean(error) && (
		error?.name === 'OverconstrainedError' ||
		error?.name === 'NotSupportedError' ||
		error?.name === 'TypeError'
	);
}
