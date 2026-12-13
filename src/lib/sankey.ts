/** Month cash-flow diagram: income on the left, spending and saving on the right. Pure layout. */

export type FlowItem = { key: string; label: string; total: number };
export type FlowNode = {
	key: string;
	label: string;
	value: number;
	kind: 'income' | 'expense' | 'savings' | 'rest' | 'drawn';
};
export type Flows = { left: FlowNode[]; right: FlowNode[]; total: number };

/**
 * Both sides must weigh the same. Spending and saving above income is drawn from earlier money
 * (`drawn`, left); income not spent is left over (`rest`, right).
 */
export function buildFlows(income: FlowItem[], expenses: FlowItem[], savings: FlowItem[]): Flows {
	const left: FlowNode[] = income
		.filter((i) => i.total > 0)
		.map((i) => ({ key: `in:${i.key}`, label: i.label, value: i.total, kind: 'income' }));
	const right: FlowNode[] = [
		...expenses
			.filter((i) => i.total > 0)
			.map((i): FlowNode => ({
				key: `out:${i.key}`,
				label: i.label,
				value: i.total,
				kind: 'expense'
			})),
		...savings
			.filter((i) => i.total > 0)
			.map((i): FlowNode => ({
				key: `save:${i.key}`,
				label: i.label,
				value: i.total,
				kind: 'savings'
			}))
	];
	const sum = (nodes: FlowNode[]) => nodes.reduce((n, x) => n + x.value, 0);
	const gap = sum(left) - sum(right);
	if (gap > 0) right.push({ key: 'rest', label: 'Reste', value: gap, kind: 'rest' });
	if (gap < 0) left.push({ key: 'drawn', label: 'Solde antérieur', value: -gap, kind: 'drawn' });
	return { left, right, total: Math.max(sum(left), sum(right)) };
}

export type Box = {
	width: number;
	height: number;
	leftX: number;
	rightX: number;
	nodeWidth: number;
	gap: number;
	minHeight: number;
};
export type Placed = FlowNode & { y: number; height: number };
export type Link = { from: string; to: string; value: number; path: string };

/** Heights follow the values, with a minimum so every node stays readable and labelled. */
function stack(nodes: FlowNode[], box: Box): Placed[] {
	const room = box.height - box.gap * Math.max(nodes.length - 1, 0) - box.minHeight * nodes.length;
	const total = nodes.reduce((n, x) => n + x.value, 0) || 1;
	let y = 0;
	return nodes.map((n) => {
		const height = box.minHeight + (n.value / total) * Math.max(room, 0);
		const placed = { ...n, y, height };
		y += height + box.gap;
		return placed;
	});
}

/** Every income feeds every outflow in proportion, drawn as ribbons between the two columns. */
export function layoutFlows(
	flows: Flows,
	box: Box
): { left: Placed[]; right: Placed[]; links: Link[] } {
	const left = stack(flows.left, box);
	const right = stack(flows.right, box);
	const leftUsed = new Map(left.map((n) => [n.key, 0]));
	const rightUsed = new Map(right.map((n) => [n.key, 0]));
	const x0 = box.leftX + box.nodeWidth;
	const x1 = box.rightX;
	const mid = (x0 + x1) / 2;
	const links: Link[] = [];
	// Ordered by the right node first so ribbons from one source do not cross each other.
	for (const l of left) {
		for (const r of right) {
			const value = (l.value * r.value) / (flows.total || 1);
			if (value <= 0) continue;
			const lh = (value / l.value) * l.height;
			const rh = (value / r.value) * r.height;
			const ly = l.y + (leftUsed.get(l.key) ?? 0);
			const ry = r.y + (rightUsed.get(r.key) ?? 0);
			leftUsed.set(l.key, (leftUsed.get(l.key) ?? 0) + lh);
			rightUsed.set(r.key, (rightUsed.get(r.key) ?? 0) + rh);
			const f = (n: number) => n.toFixed(1);
			const path =
				`M${f(x0)} ${f(ly)} C${f(mid)} ${f(ly)} ${f(mid)} ${f(ry)} ${f(x1)} ${f(ry)}` +
				` L${f(x1)} ${f(ry + rh)} C${f(mid)} ${f(ry + rh)} ${f(mid)} ${f(ly + lh)} ${f(x0)} ${f(ly + lh)} Z`;
			links.push({ from: l.key, to: r.key, value, path });
		}
	}
	return { left, right, links };
}
