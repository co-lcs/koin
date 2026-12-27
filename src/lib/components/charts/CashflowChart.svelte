<script lang="ts">
	import { Chart, Link, Rect, Svg, Text } from 'layerchart';
	import { Sankey } from 'layerchart/graph';
	import { formatAmount } from '#lib/format.js';
	import type { Flow, FlowNode } from '#lib/reports.js';
	import ChartTable from './ChartTable.svelte';

	type Props = { flow: Flow };
	let { flow }: Props = $props();

	const COLORS: Record<FlowNode['kind'], string> = {
		income: 'var(--s1)',
		hub: 'var(--text-3)',
		expense: 'var(--s2)',
		savings: 'var(--s4)',
		rest: 'var(--s5)',
		deficit: 'var(--warn)'
	};
	// Layout nodes carry the extra `kind` property of the data they come from.
	const colorOf = (n: object) => COLORS[(n as FlowNode).kind];
	const rows = $derived(
		flow.links.map((l) => ({
			name: `${flow.nodes[l.source].label} → ${flow.nodes[l.target].label}`,
			values: [l.value]
		}))
	);
</script>

<div class="chart" role="img" aria-label="Des revenus aux dépenses, à l’épargne et au reste">
	<Chart
		data={structuredClone($state.snapshot(flow))}
		padding={{ left: 76, right: 84, top: 8, bottom: 8 }}
	>
		<Svg>
			<Sankey nodeWidth={10} nodePadding={14} nodeAlign="justify">
				{#snippet children({ nodes, links })}
					{#each links as link, i (i)}
						<Link
							data={link}
							sankey
							stroke={colorOf((link.source as FlowNode).kind === 'hub' ? link.target : link.source)}
							strokeOpacity={0.35}
							strokeWidth={Math.max(1, link.width ?? 1)}
							fill="none"
						/>
					{/each}
					{#each nodes as node (node.id)}
						{@const left = (node.x0 ?? 0) < 20}
						{@const hub = node.kind === 'hub'}
						<Rect
							x={node.x0}
							y={node.y0}
							width={(node.x1 ?? 0) - (node.x0 ?? 0)}
							height={Math.max(2, (node.y1 ?? 0) - (node.y0 ?? 0))}
							fill={colorOf(node)}
							rx={2}
						/>
						{#if hub}
							<Text
								value={node.label}
								x={((node.x0 ?? 0) + (node.x1 ?? 0)) / 2}
								y={(node.y0 ?? 0) - 6}
								textAnchor="middle"
								class="node-label"
							/>
						{:else}
							<Text
								value={node.label}
								x={left ? (node.x0 ?? 0) - 6 : (node.x1 ?? 0) + 6}
								y={((node.y0 ?? 0) + (node.y1 ?? 0)) / 2}
								textAnchor={left ? 'end' : 'start'}
								verticalAnchor="middle"
								class="node-label"
							/>
						{/if}
					{/each}
				{/snippet}
			</Sankey>
		</Svg>
	</Chart>
</div>
<ChartTable label="flux de la période" columns={['Montant']} {rows} />
<p class="muted">
	Les parts d’une dépense commune comptent pour ce que vous supportez ; un revenu compte pour la
	personne qui l’a saisi. Total des flux : {formatAmount(
		flow.links.filter((l) => flow.nodes[l.target].kind === 'hub').reduce((s, l) => s + l.value, 0)
	)}.
</p>

<style>
	.chart {
		height: 300px;
	}
	.chart :global(.node-label) {
		font-size: var(--fs-caption);
		fill: var(--text);
	}
</style>
