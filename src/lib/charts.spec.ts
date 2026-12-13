import { describe, expect, it } from 'vitest';
import { areaPath, barPercent, compareBar, linePath, scaleSeries, yearColumns } from './charts.js';

const box = { width: 100, height: 50, padX: 10, padTop: 5, padBottom: 5 };

describe('scaleSeries', () => {
	it('puts the lowest value at the bottom and the highest at the top', () => {
		const { points } = scaleSeries([0, 10], box);
		expect(points[0]).toEqual({ x: 10, y: 45 });
		expect(points[1]).toEqual({ x: 90, y: 5 });
	});
	it('draws a flat or single series in the middle', () => {
		expect(scaleSeries([7, 7, 7], box).points.every((p) => p.y === 25)).toBe(true);
		expect(scaleSeries([7], box).points[0].x).toBe(50);
	});
	it('gives the zero line only when the series crosses zero', () => {
		expect(scaleSeries([-5, 5], box).zeroY).toBe(25);
		expect(scaleSeries([1, 5], box).zeroY).toBeNull();
	});
	it('handles nothing', () => {
		expect(scaleSeries([], box)).toEqual({ points: [], zeroY: null });
	});
});

describe('paths', () => {
	it('builds a line and a closed area', () => {
		const pts = [
			{ x: 0, y: 10 },
			{ x: 5, y: 20 }
		];
		expect(linePath(pts)).toBe('M0.0 10.0 L5.0 20.0');
		expect(areaPath(pts, 50)).toBe('M0.0 10.0 L5.0 20.0 L5.0 50 L0.0 50 Z');
		expect(areaPath([], 50)).toBe('');
	});
});

describe('barPercent', () => {
	it('is proportional with a visible minimum', () => {
		expect(barPercent(50, 100)).toBe(50);
		expect(barPercent(1, 1000)).toBe(2);
		expect(barPercent(0, 100)).toBe(0);
		expect(barPercent(5, 0)).toBe(0);
	});
});

describe('yearColumns', () => {
	const b = { width: 120, height: 100, padX: 0, padTop: 0, padBottom: 0 };
	it('splits the bar at the plan and marks the overrun', () => {
		const [c] = yearColumns([{ planned: 50, spent: 100 }], b);
		expect(c.withinHeight).toBe(50);
		expect(c.overHeight).toBe(50);
		expect(c.dotY).toBe(50);
	});
	it('keeps a bar under the plan whole, with no overrun', () => {
		const [c] = yearColumns([{ planned: 100, spent: 40 }], b);
		expect(c.withinHeight).toBe(40);
		expect(c.overHeight).toBe(0);
	});
	it('shows no dot without a plan, and no overrun either', () => {
		const [c] = yearColumns([{ planned: 0, spent: 30 }], b);
		expect(c.dotY).toBeNull();
		expect(c.overHeight).toBe(0);
	});
	it('does not count more than planned as an overrun for savings', () => {
		const [c] = yearColumns([{ planned: 50, spent: 100 }], b, false);
		expect(c.overHeight).toBe(0);
		expect(c.withinHeight).toBe(100);
	});
	it('survives an empty year', () => {
		expect(yearColumns([], b)).toEqual([]);
		expect(yearColumns([{ planned: 0, spent: 0 }], b)[0].withinHeight).toBe(0);
	});
});

describe('compareBar', () => {
	it('puts the overrun beyond the plan', () => {
		const b = compareBar(50, 75, 100);
		expect(b).toEqual({ planned: 50, within: 50, over: 25 });
	});
	it('stays inside the plan when under it', () => {
		expect(compareBar(80, 20, 100)).toEqual({ planned: 80, within: 20, over: 0 });
	});
	it('has no overrun without a plan or for savings', () => {
		expect(compareBar(0, 30, 100).over).toBe(0);
		expect(compareBar(50, 75, 100, false)).toEqual({ planned: 50, within: 75, over: 0 });
	});
	it('survives a zero scale', () => {
		expect(compareBar(0, 0, 0)).toEqual({ planned: 0, within: 0, over: 0 });
	});
});
