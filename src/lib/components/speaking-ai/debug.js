export function truncateDebugText(text, limit = 4000) {
	if (!text) return '';
	if (text.length <= limit) return text;

	return `${text.slice(0, limit)}\n... ${text.length - limit} more characters`;
}

export function formatOpenAiErrorForMessage(result) {
	const error = result.bodyJson?.error;

	if (error?.message) {
		return error.message;
	}

	return truncateDebugText(result.bodyText, 800);
}

export function parseMaybeJson(text) {
	if (!text) return null;

	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

export function getResponseHeaders(response) {
	const headers = {};

	for (const [key, value] of response.headers.entries()) {
		headers[key] = value;
	}

	return redactDebugValue(headers);
}

export function summarizeRequestHeaders(headers = {}) {
	if (headers instanceof Headers) {
		return getHeaderEntries(headers);
	}

	if (Array.isArray(headers)) {
		return redactDebugValue(Object.fromEntries(headers));
	}

	return redactDebugValue(headers);
}

export function getHeaderEntries(headers) {
	const entries = {};

	for (const [key, value] of headers.entries()) {
		entries[key] = value;
	}

	return redactDebugValue(entries);
}

export function redactDebugValue(value, key = '') {
	if (value == null) return value;

	if (typeof value === 'string') {
		if (/authorization|api[_-]?key|client[_-]?secret|secret|token/i.test(key)) {
			return redactSecret(value);
		}

		return redactSecret(value);
	}

	if (Array.isArray(value)) {
		return value.map((item) => redactDebugValue(item));
	}

	if (typeof value === 'object') {
		return Object.fromEntries(
			Object.entries(value).map(([entryKey, entryValue]) => [
				entryKey,
				redactDebugValue(entryValue, entryKey)
			])
		);
	}

	return value;
}

export function redactSecret(text) {
	return text
		.replace(/Bearer\s+[A-Za-z0-9._-]+/g, 'Bearer [redacted]')
		.replace(/\b(?:sk|ek|sess|rt)_[A-Za-z0-9._-]{8,}/g, (match) => `${match.slice(0, 4)}...[redacted]`);
}

export function formatDebugEntry(entry) {
	return JSON.stringify(entry.details, null, 2);
}
