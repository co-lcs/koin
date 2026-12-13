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
