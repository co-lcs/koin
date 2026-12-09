type Entry = {
	failures: number;
	windowStart: number;
	level: number;
	lockedUntil: number;
	lastLock: number;
};

export type LimiterOptions = {
	maxFailures: number;
	windowMs: number;
	/** Lock duration per successive lockout; the last value repeats. */
	lockMs: number[];
	/** Quiet period after which the escalation level resets. */
	levelResetMs: number;
	now?: () => number;
};

/** In-memory failure counter with escalating lockouts (single instance only). */
export class FailureLimiter {
	private entries = new Map<string, Entry>();
	private now: () => number;

	constructor(private opts: LimiterOptions) {
		this.now = opts.now ?? Date.now;
	}

	check(key: string): { allowed: boolean; retryAfterMs: number } {
		const entry = this.entries.get(key);
		const wait = entry ? entry.lockedUntil - this.now() : 0;
		return wait > 0 ? { allowed: false, retryAfterMs: wait } : { allowed: true, retryAfterMs: 0 };
	}

	fail(key: string): void {
		const now = this.now();
		let e = this.entries.get(key);
		if (!e) {
			e = { failures: 0, windowStart: now, level: 0, lockedUntil: 0, lastLock: 0 };
			this.entries.set(key, e);
		}
		if (now - e.windowStart > this.opts.windowMs) {
			e.failures = 0;
			e.windowStart = now;
		}
		e.failures++;
		if (e.failures >= this.opts.maxFailures) {
			if (now - e.lastLock > this.opts.levelResetMs) e.level = 0;
			const { lockMs } = this.opts;
			e.lockedUntil = now + lockMs[Math.min(e.level, lockMs.length - 1)];
			e.level++;
			e.lastLock = now;
			e.failures = 0;
			e.windowStart = now;
		}
		if (this.entries.size > 10_000) this.prune(now);
	}

	success(key: string): void {
		this.entries.delete(key);
	}

	private prune(now: number) {
		for (const [k, e] of this.entries) {
			if (e.lockedUntil < now && now - e.windowStart > this.opts.levelResetMs)
				this.entries.delete(k);
		}
	}
}
