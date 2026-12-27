<script lang="ts">
	import { AreaChart } from 'layerchart';
	import { formatEuros } from '#lib/format.js';
	import { monthLabel } from '#lib/budget.js';
	import ChartTable from './ChartTable.svelte';

	type Props = { points: { month: string; total: number }[] };
	let { points }: Props = $props();

	const short = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });
	const labels = $derived(points.map((p) => short.format(new Date(`${p.month}-01T00:00:00Z`))));
	// Months are positions 0…n-1: a time scale would put its ticks on local midnights instead.
	const data = $derived(points.map((p, i) => ({ i, total: p.total })));
	const ticks = $derived(points.map((_, i) => i).filter((i) => points.length <= 6 || i % 2 === 0));
</script>

<div class="chart" role="img" aria-label="Patrimoine à la fin de chaque mois">
	<AreaChart
		{data}
		x="i"
		series={[{ key: 'total', label: 'Patrimoine', color: 'var(--s1)' }]}
		padding={{ left: 56, bottom: 30, top: 8, right: 8 }}
		props={{
			xAxis: { ticks, format: (i: number) => labels[Math.round(i)] ?? '' },
			yAxis: { format: (v: number) => formatEuros(Math.round(v)), ticks: 4 }
		}}
	/>
</div>
<ChartTable
	label="patrimoine"
	columns={['Patrimoine']}
	rows={points.map((p) => ({ name: monthLabel(p.month), values: [p.total] }))}
/>

<style>
	.chart {
		height: 220px;
	}
</style>
