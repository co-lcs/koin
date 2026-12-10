export const RECURRENCE_UNITS = ['week', 'month', 'year'] as const;
export type RecurrenceUnit = (typeof RECURRENCE_UNITS)[number];

export const UNIT_OPTIONS = [
	{ value: 'week', label: 'Chaque semaine' },
	{ value: 'month', label: 'Chaque mois' },
	{ value: 'year', label: 'Chaque année' }
] as const;

export function frequencyLabel(unit: RecurrenceUnit, every: number): string {
	if (every === 1) return UNIT_OPTIONS.find((o) => o.value === unit)!.label;
	if (unit === 'week') return `Toutes les ${every} semaines`;
	return `Tous les ${every} ${unit === 'month' ? 'mois' : 'ans'}`;
}

type Schedule = { startOn: string; unit: RecurrenceUnit; every: number };

/**
 * Date of the n-th occurrence (0 = the start), as YYYY-MM-DD. Always counted from the start, so a
 * monthly schedule on the 31st falls on the last day of shorter months and then returns to the 31st.
 */
export function occurrence({ startOn, unit, every }: Schedule, n: number): string {
	const [y, m, d] = startOn.split('-').map(Number);
	if (unit === 'week') return iso(Date.UTC(y, m - 1, d + 7 * every * n));
	const month = m - 1 + (unit === 'month' ? 1 : 12) * every * n;
	const lastDay = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
	return iso(Date.UTC(y, month, Math.min(d, lastDay)));
}

const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

/** First occurrence at index `from` or later that is not before `minDate`. */
export function nextFrom(schedule: Schedule, from: number, minDate: string) {
	let index = from;
	while (occurrence(schedule, index) < minDate) index++;
	return { index, date: occurrence(schedule, index) };
}
