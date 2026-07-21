export function formatDuration(milliseconds) {
	const totalSeconds = Math.floor(milliseconds / 1000);
	const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
	const seconds = String(totalSeconds % 60).padStart(2, '0');
	const tenths = Math.floor((milliseconds % 1000) / 100);

	return `${minutes}:${seconds}.${tenths}`;
}

export function formatBytes(bytes) {
	if (!bytes) return '-';

	const units = ['B', 'KB', 'MB', 'GB'];
	let value = bytes;
	let unitIndex = 0;

	while (value >= 1024 && unitIndex < units.length - 1) {
		value /= 1024;
		unitIndex += 1;
	}

	return `${value.toFixed(value >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export function formatDateTime(date) {
	return new Intl.DateTimeFormat('ko-KR', {
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	}).format(date);
}

export function getSourceLabel(type) {
	if (type === 'microphone') return '마이크 녹음';
	if (type === 'file') return '파일 입력';
	return '-';
}

export function getFileExtension(type) {
	if (type.includes('mp4')) return 'm4a';
	if (type.includes('ogg')) return 'ogg';
	if (type.includes('wav')) return 'wav';
	if (type.includes('mpeg')) return 'mp3';
	return 'webm';
}

export function getErrorMessage(error) {
	return error instanceof Error ? error.message : '알 수 없는 문제가 발생했습니다.';
}
