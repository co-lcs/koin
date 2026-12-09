import { describe, expect, it } from 'vitest';
import { FailureLimiter } from './rate-limit.js';

function make() {
	let t = 0;
	const limiter = new FailureLimiter({
		maxFailures: 3,
		windowMs: 15 * 60_000,
		lockMs: [60_000, 300_000],
		levelResetMs: 3_600_000,
		now: () => t
	});
	return { limiter, advance: (ms: number) => (t += ms) };
}

describe('FailureLimiter', () => {
	it('locks after max failures, then releases', () => {
		const { limiter, advance } = make();
		limiter.fail('a');
		limiter.fail('a');
		expect(limiter.check('a').allowed).toBe(true);
		limiter.fail('a');
		expect(limiter.check('a')).toEqual({ allowed: false, retryAfterMs: 60_000 });
		advance(60_001);
		expect(limiter.check('a').allowed).toBe(true);
	});

	it('escalates on repeated lockouts and caps at the last value', () => {
		const { limiter, advance } = make();
		for (let round = 0; round < 3; round++) {
			for (let i = 0; i < 3; i++) limiter.fail('a');
			const wait = limiter.check('a').retryAfterMs;
			expect(wait).toBe(round === 0 ? 60_000 : 300_000);
			advance(wait + 1);
		}
	});

	it('forgets failures after the window and clears on success', () => {
		const { limiter, advance } = make();
		limiter.fail('a');
		limiter.fail('a');
		advance(16 * 60_000);
		limiter.fail('a');
		expect(limiter.check('a').allowed).toBe(true);
		limiter.success('a');
		limiter.fail('a');
		limiter.fail('a');
		expect(limiter.check('a').allowed).toBe(true);
	});

	it('keeps keys independent', () => {
		const { limiter } = make();
		for (let i = 0; i < 3; i++) limiter.fail('a');
		expect(limiter.check('b').allowed).toBe(true);
	});
});
