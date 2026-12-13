/** Geometry helpers for the hand-drawn SVG charts. */

export type Box = {
	width: number;
	height: number;
	padX: number;
	padTop: number;
	padBottom: number;
};

/**
 * Screen coordinates of a series, evenly spread on x. The y range always includes zero when the
 * values touch it, and a flat series is drawn in the middle instead of dividing by zero.
 */
export function scaleSeries(
	values: number[],
	box: Box
): { points: { x: number; y: number }[]; zeroY: number | null } {
	if (values.length === 0) return { points: [], zeroY: null };
	const lo = Math.min(...values);
	const hi = Math.max(...values);
	const span = hi - lo;
	const top = box.padTop;
	const bottom = box.height - box.padBottom;
	const y = (v: number) =>
		span === 0 ? (top + bottom) / 2 : bottom - ((v - lo) / span) * (bottom - top);
	const left = box.padX;
	const right = box.width - box.padX;
	const x = (i: number) =>
		values.length === 1 ? (left + right) / 2 : left + (i / (values.length - 1)) * (right - left);
	return {
		points: values.map((v, i) => ({ x: x(i), y: y(v) })),
		zeroY: lo < 0 && hi > 0 ? y(0) : null
	};
}

/** `M x y L x y …` */
export function linePath(points: { x: number; y: number }[]): string {
	return points
		.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
		.join(' ');
}

/** The line closed down to `baseline`, for an area fill. */
export function areaPath(points: { x: number; y: number }[], baseline: number): string {
	if (points.length === 0) return '';
	const first = points[0];
	const last = points[points.length - 1];
	return `${linePath(points)} L${last.x.toFixed(1)} ${baseline} L${first.x.toFixed(1)} ${baseline} Z`;
}

/** Bar width in percent of the largest amount; a non-zero amount stays visible. */
export function barPercent(amount: number, max: number): number {
	if (max <= 0 || amount <= 0) return 0;
	return Math.max(2, Math.round((amount / max) * 100));
}

export type YearColumn = {
	x: number;
	width: number;
	/** Bar from the baseline up to what was spent, split at the planned amount. */
	withinTop: number;
	withinHeight: number;
	overTop: number;
	overHeight: number;
	/** Height of the planned-amount dot; null when nothing was planned. */
	dotY: number | null;
};

/**
 * Columns of the yearly envelope view: bar = spent, dot = planned, and the part of the bar above
 * the plan (`overHeight`) is drawn hatched. `countOver` is false for savings, where putting more
 * aside than planned is not an overrun.
 */
export function yearColumns(
	rows: readonly { planned: number; spent: number }[],
	box: { width: number; height: number; padX: number; padTop: number; padBottom: number },
	countOver = true
): YearColumn[] {
	const max = Math.max(1, ...rows.map((r) => Math.max(r.planned, r.spent)));
	const bottom = box.height - box.padBottom;
	const usable = bottom - box.padTop;
	const slot = (box.width - 2 * box.padX) / Math.max(rows.length, 1);
	const h = (v: number) => (v / max) * usable;
	return rows.map((r, i) => {
		const within = countOver && r.planned > 0 ? Math.min(r.spent, r.planned) : r.spent;
		const over = countOver && r.planned > 0 ? Math.max(0, r.spent - r.planned) : 0;
		return {
			x: box.padX + i * slot + slot * 0.18,
			width: slot * 0.64,
			withinTop: bottom - h(within),
			withinHeight: h(within),
			overTop: bottom - h(within + over),
			overHeight: h(over),
			dotY: r.planned > 0 ? bottom - h(r.planned) : null
		};
	});
}

/** Horizontal planned-versus-used bar, in percent of `max`: the used part inside the plan, and the part beyond it. */
export function compareBar(
	planned: number,
	spent: number,
	max: number,
	countOver = true
): { planned: number; within: number; over: number } {
	if (max <= 0) return { planned: 0, within: 0, over: 0 };
	const pct = (v: number) => (v / max) * 100;
	const hasPlan = countOver && planned > 0;
	return {
		planned: pct(planned),
		within: pct(hasPlan ? Math.min(spent, planned) : spent),
		over: hasPlan ? pct(Math.max(0, spent - planned)) : 0
	};
}
