import { describe, it, expect } from 'vitest';
import { pickPreferredAudioDevice } from './speaking-ai/audio.js';

describe('pickPreferredAudioDevice', () => {
	it('prefers a real microphone over SB X-Fi line or SPDIF inputs', () => {
		const devices = [
			{ deviceId: 'sb-xfi', label: '마이크(SB X-Fi Xtreme Audio)' },
			{ deviceId: 'line-in', label: '라인 입력(SB X-Fi Xtreme Audio)' },
			{ deviceId: 'spdif', label: 'SPDIF 입력(SB X-Fi Xtreme Audio)' },
			{ deviceId: 'realtek', label: '마이크(Realtek High Definition Audio)' }
		];

		expect(pickPreferredAudioDevice(devices)).toEqual({ deviceId: 'realtek', label: '마이크(Realtek High Definition Audio)' });
	});

	it('falls back to the default audio input when available', () => {
		const devices = [
			{ deviceId: 'default', label: 'Default - 마이크(Realtek High Definition Audio)' },
			{ deviceId: 'sb-xfi', label: '마이크(SB X-Fi Xtreme Audio)' }
		];

		expect(pickPreferredAudioDevice(devices)).toEqual({ deviceId: 'default', label: 'Default - 마이크(Realtek High Definition Audio)' });
	});
});
