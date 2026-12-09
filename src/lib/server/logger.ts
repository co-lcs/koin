import pino from 'pino';

/** Structured logs. Redaction is a safety net: never pass secrets, amounts or labels to the logger. */
export const logger = pino({
	level: process.env.LOG_LEVEL ?? 'info',
	redact: {
		paths: ['*.password', '*.token', '*.code', '*.secret', '*.cookie', 'req.headers.cookie'],
		censor: '[redacted]'
	}
});
