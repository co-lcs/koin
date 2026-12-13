import { describe, expect, it } from 'vitest';
import { areaPath, barPercent, linePath, scaleSeries } from './charts.js';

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
