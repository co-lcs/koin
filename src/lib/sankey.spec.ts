import { describe, expect, it } from 'vitest';
import { buildFlows, layoutFlows } from './sankey.js';

const item = (key: string, total: number) => ({ key, label: key, total });
const box = {
	width: 300,
	height: 200,
	leftX: 100,
	rightX: 200,
	nodeWidth: 8,
	gap: 6,
	minHeight: 10
};

describe('buildFlows', () => {
	it('keeps what is not spent as a rest', () => {
		const f = buildFlows([item('pay', 1000)], [item('rent', 600)], [item('livret', 100)]);
		expect(f.right.at(-1)).toMatchObject({ kind: 'rest', value: 300 });
		expect(f.total).toBe(1000);
	});
	it('draws on earlier money when spending exceeds income', () => {
		const f = buildFlows([item('pay', 500)], [item('rent', 800)], []);
		expect(f.left.at(-1)).toMatchObject({ kind: 'drawn', value: 300 });
		expect(f.total).toBe(800);
	});
	it('ignores empty lines and balanced months have no filler', () => {
		const f = buildFlows([item('pay', 100), item('zero', 0)], [item('a', 100)], []);
		expect(f.left).toHaveLength(1);
		expect(f.right).toHaveLength(1);
	});
	it('handles a month with nothing', () => {
		expect(buildFlows([], [], [])).toEqual({ left: [], right: [], total: 0 });
	});
});

describe('layoutFlows', () => {
	it('splits each node into ribbons that sum to its value', () => {
		const flows = buildFlows(
			[item('a', 600), item('b', 400)],
			[item('x', 700), item('y', 300)],
			[]
		);
		const { links } = layoutFlows(flows, box);
		const from = (k: string) => links.filter((l) => l.from === k).reduce((n, l) => n + l.value, 0);
		const to = (k: string) => links.filter((l) => l.to === k).reduce((n, l) => n + l.value, 0);
		expect(from('in:a')).toBeCloseTo(600);
		expect(to('out:x')).toBeCloseTo(700);
	});
	it('keeps nodes inside the box and in order', () => {
		const flows = buildFlows([item('a', 1000)], [item('x', 990), item('y', 1)], []);
		const { right } = layoutFlows(flows, box);
		expect(right[0].y).toBe(0);
		expect(right[1].y).toBeGreaterThan(right[0].y + right[0].height);
		expect(right.at(-1)!.y + right.at(-1)!.height).toBeLessThanOrEqual(box.height + 0.001);
		expect(right[1].height).toBeGreaterThanOrEqual(box.minHeight);
	});
	it('draws nothing for an empty month', () => {
		expect(layoutFlows(buildFlows([], [], []), box)).toEqual({ left: [], right: [], links: [] });
	});
});
