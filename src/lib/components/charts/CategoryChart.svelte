<script lang="ts">
	import { BarChart } from 'layerchart';
	import { formatEuros } from '#lib/format.js';
	import type { Slice } from '#lib/reports.js';
	import ChartTable from './ChartTable.svelte';

	type Props = { slices: Slice[] };
	let { slices }: Props = $props();
	const total = $derived(slices.reduce((sum, s) => sum + s.amount, 0));
</script>

<div
	class="chart"
	style:height="{Math.max(slices.length, 1) * 44 + 16}px"
	role="img"
	aria-label="Dépenses par catégorie sur la période"
>
	<BarChart
		data={slices}
		orientation="horizontal"
		x="amount"
		y="label"
		series={[{ key: 'amount', label: 'Dépenses', color: 'var(--s1)' }]}
		padding={{ left: 104, right: 56, top: 4, bottom: 4 }}
		bandPadding={0.3}
		grid={false}
		props={{
			xAxis: { format: (v: number) => formatEuros(Math.round(v)), ticks: 3 },
			bars: { radius: 4, stroke: 'none', strokeWidth: 0 }
		}}
	/>
</div>
<ChartTable
	label="dépenses par catégorie"
	columns={['Montant']}
	rows={[
		...slices.map((s) => ({ name: s.label, values: [s.amount] })),
		{ name: 'Total', values: [total] }
	]}
/>

<style>
	.chart {
		min-height: 60px;
	}
</style>
