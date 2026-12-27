import { formatAmount } from './format.js';

/** Pure helpers of the notifications, shared by the server, the service worker and the account page. */

export const MAX_DEVICES = 10;
/** A subscription is dropped after this many failed sends in a row. */
export const MAX_FAILURES = 5;

export const ALERT_KINDS = ['envelopeOver', 'partnerActivity', 'recurrenceCreated'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export const ALERT_LABELS: Record<AlertKind, { title: string; hint: string }> = {
	envelopeOver: {
		title: 'Enveloppe dépassée',
		hint: 'Une de tes enveloppes dépasse le prévu du mois.'
	},
	partnerActivity: {
		title: 'Activité de l’autre membre',
		hint: 'Une dépense partagée est ajoutée, ou un remboursement t’est fait.'
	},
	recurrenceCreated: {
		title: 'Opération récurrente créée',
		hint: 'Une de tes récurrences vient de passer.'
	}
};

// ---------------------------------------------------------------- push services

/**
 * The server sends to the address the browser gave it: only the push services of the browsers may
 * be reached, or a signed-in user could make the server call any address (SSRF). `extraHosts` is
 * for tests (any port, https only: the sending library always uses TLS).
 */
const PUSH_HOSTS = [
	/^fcm\.googleapis\.com$/,
	/^android\.googleapis\.com$/,
	/^(updates|updates-autopush(\.stage)?)\.push\.services\.mozilla\.com$/,
	/^[a-z0-9.-]+\.push\.apple\.com$/,
	/^push\.apple\.com$/,
	/^[a-z0-9.-]+\.notify\.windows\.com$/
];

export function isAllowedEndpoint(raw: string, extraHosts: readonly string[] = []): boolean {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return false;
	}
	if (url.username || url.password) return false;
	if (extraHosts.includes(url.hostname)) return url.protocol === 'https:';
	return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some((re) => re.test(url.hostname));
}

// ------------------------------------------------------------------- payload

export type PushPayload = { title: string; body: string; url: string; tag: string };

/** Only a path of this application: a notification can never open another site. */
export const safeUrl = (url: unknown): string =>
	typeof url === 'string' && /^\/(?![/\\])/.test(url) ? url : '/';

/** Reads what the server sent; anything unexpected still gives a harmless notification. */
export function parsePayload(text: string): PushPayload {
	let data: Record<string, unknown> = {};
	try {
		const parsed = JSON.parse(text);
		if (parsed && typeof parsed === 'object') data = parsed;
	} catch {
		// Not JSON: show the generic notification below.
	}
	const str = (v: unknown, fallback: string, max: number) =>
		typeof v === 'string' && v.trim() ? v.slice(0, max) : fallback;
	return {
		title: str(data.title, 'Koin', 80),
		body: str(data.body, 'Ouvre l’application pour voir.', 240),
		url: safeUrl(data.url),
		tag: str(data.tag, 'koin', 80)
	};
}

// ------------------------------------------------------------------- messages

export function envelopeOverMessage(name: string, spent: number, allocated: number): PushPayload {
	return {
		title: 'Enveloppe dépassée',
		body: `« ${name} » : ${formatAmount(spent)} dépensés sur ${formatAmount(allocated)} prévus.`,
		url: '/enveloppes',
		tag: 'envelope-over'
	};
}

export function sharedExpenseMessage(who: string, amount: number, note: string): PushPayload {
	const what = note.trim() ? ` : ${note.trim()}` : '';
	return {
		title: 'Dépense partagée',
		body: `${who} a ajouté une dépense de ${formatAmount(amount)}${what}.`,
		url: '/rembourser',
		tag: 'shared-expense'
	};
}

export function settlementMessage(who: string, amount: number): PushPayload {
	return {
		title: 'Remboursement reçu',
		body: `${who} t’a remboursé ${formatAmount(amount)}.`,
		url: '/rembourser',
		tag: 'settlement'
	};
}

export function recurrenceMessage(note: string, amount: number, kind: string): PushPayload {
	const label = note.trim() || 'Opération récurrente';
	const signed = formatAmount(kind === 'income' ? amount : -amount);
	return {
		title: 'Opération récurrente créée',
		body: `${label} : ${signed}.`,
		url: '/',
		tag: 'recurrence'
	};
}

// ------------------------------------------------------------------- device

/** "Chrome · Linux", from a user agent, to recognise a device in a list. */
export function deviceLabel(ua: string): string {
	const browser = /Edg\//.test(ua)
		? 'Edge'
		: /OPR\/|Opera/.test(ua)
			? 'Opera'
			: /Firefox\//.test(ua)
				? 'Firefox'
				: /Chrome\/|CriOS\//.test(ua)
					? 'Chrome'
					: /Safari\//.test(ua)
						? 'Safari'
						: 'Navigateur';
	const system = /iPhone/.test(ua)
		? 'iPhone'
		: /iPad/.test(ua)
			? 'iPad'
			: /Android/.test(ua)
				? 'Android'
				: /Windows/.test(ua)
					? 'Windows'
					: /Mac OS X|Macintosh/.test(ua)
						? 'Mac'
						: /Linux|X11/.test(ua)
							? 'Linux'
							: '';
	return system ? `${browser} · ${system}` : browser;
}
