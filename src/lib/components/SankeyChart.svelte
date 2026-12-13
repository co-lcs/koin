<script lang="ts">
	import { formatAmount } from '#lib/format.js';
	import { buildFlows, layoutFlows, type FlowItem, type FlowNode } from '#lib/sankey.js';

	type Props = { income: FlowItem[]; expenses: FlowItem[]; savings: FlowItem[] };
	let { income, expenses, savings }: Props = $props();

	const box = {
		width: 360,
		height: 400,
		leftX: 92,
		rightX: 252,
		nodeWidth: 10,
		gap: 22,
		minHeight: 30
	};
	const flows = $derived(buildFlows(income, expenses, savings));
	const layout = $derived(layoutFlows(flows, box));
	const short = (s: string) => (s.length > 12 ? `${s.slice(0, 11)}…` : s);
	const colour = (n: FlowNode) =>
		n.kind === 'income'
			? 'var(--accent)'
			: n.kind === 'savings'
				? 'var(--s2)'
				: n.kind === 'expense'
					? 'var(--s4)'
					: 'var(--line-strong)';
	const nodeOf = (key: string) => [...layout.left, ...layout.right].find((n) => n.key === key)!;
	const summary = $derived(
		`Flux du mois : ${flows.left.map((n) => `${n.label} ${formatAmount(n.value)}`).join(', ')} vers ${flows.right.map((n) => `${n.label} ${formatAmount(n.value)}`).join(', ')}`
	);
</script>

<svg viewBox="0 0 {box.width} {box.height}" role="img" aria-label={summary}>
	{#each layout.links as l (l.from + l.to)}
		<path d={l.path} fill={colour(nodeOf(l.to))} class="link">
			<title>
				{nodeOf(l.from).label} → {nodeOf(l.to).label} : {formatAmount(Math.round(l.value))}
			</title>
		</path>
	{/each}
	{#each layout.left as n (n.key)}
		<rect x={box.leftX} y={n.y} width={box.nodeWidth} height={n.height} rx="2" fill={colour(n)} />
		<text x={box.leftX - 6} y={n.y + n.height / 2 - 1} text-anchor="end" class="label">
			{short(n.label)}
		</text>
		<text x={box.leftX - 6} y={n.y + n.height / 2 + 12} text-anchor="end" class="amount">
			{formatAmount(n.value)}
		</text>
	{/each}
	{#each layout.right as n (n.key)}
		<rect x={box.rightX} y={n.y} width={box.nodeWidth} height={n.height} rx="2" fill={colour(n)} />
		<text x={box.rightX + box.nodeWidth + 6} y={n.y + n.height / 2 - 1} class="label">
			{short(n.label)}
		</text>
		<text x={box.rightX + box.nodeWidth + 6} y={n.y + n.height / 2 + 12} class="amount">
			{formatAmount(n.value)}
		</text>
	{/each}
</svg>

<style>
	svg {
		width: 100%;
		height: auto;
		display: block;
	}
	.link {
		opacity: 0.28;
	}
	.link:hover {
		opacity: 0.5;
	}
	.label {
		font-size: 13px;
		font-weight: 600;
		fill: var(--text);
	}
	.amount {
		font-size: 11.5px;
		fill: var(--text-2);
	}
</style>
