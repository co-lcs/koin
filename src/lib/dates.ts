/** Today's date as YYYY-MM-DD in the application's timezone (France). */
export function todayParis(now: Date = new Date()): string {
	return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(now);
}
