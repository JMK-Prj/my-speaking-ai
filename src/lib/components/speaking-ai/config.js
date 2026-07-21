export const REALTIME_MODEL = 'gpt-realtime-2.1';
export const REALTIME_VOICE = 'alloy';
export const ENGLISH_TUTOR_INSTRUCTIONS = `
You are a warm, patient English conversation tutor.
Hold a natural spoken conversation in English.
Keep responses short enough for speaking practice.
When the learner makes a meaningful mistake, briefly model the corrected sentence and continue the conversation.
Ask one friendly follow-up question at a time.
If the learner seems stuck, give a small hint in simple Korean, then return to English.
`;

export const STATUS_LABELS = {
	idle: '대기 중',
	requesting: '권한 확인 중',
	recording: '녹음 중',
	paused: '일시정지',
	processing: '저장 중',
	ready: '입력 완료',
	error: '확인 필요'
};

export const REALTIME_LABELS = {
	idle: '대기 중',
	connecting: '연결 중',
	connected: '회화 중',
	muted: '마이크 꺼짐',
	error: '연결 오류'
};

export const PERMISSION_LABELS = {
	unknown: '대기',
	granted: '허용됨',
	blocked: '차단됨',
	unsupported: '지원 안 됨'
};
