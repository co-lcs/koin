<script lang="ts">
	import { BarChart } from 'layerchart';
	import { formatEuros } from '#lib/format.js';
	import { monthLabel } from '#lib/budget.js';
	import ChartTable from './ChartTable.svelte';

	type Props = { series: { month: string; planned: number; spent: number }[] };
	let { series }: Props = $props();

	const short = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });
	const data = $derived(
		series.map((s) => ({
			label: short.format(new Date(`${s.month}-01T00:00:00Z`)),
			planned: s.planned,
			spent: s.spent
		}))
	);
</script>

<ul class="legend" aria-hidden="true">
	<li><span class="swatch planned"></span>Prévu</li>
	<li><span class="swatch spent"></span>Réel</li>
</ul>
<div class="chart" role="img" aria-label="Budget prévu et dépensé, mois par mois">
	<BarChart
		{data}
		x="label"
		series={[
			{ key: 'planned', label: 'Prévu', color: 'var(--line-strong)' },
			{ key: 'spent', label: 'Réel', color: 'var(--s1)' }
		]}
		seriesLayout="group"
		padding={{ left: 56, bottom: 24, top: 8, right: 8 }}
		props={{
			yAxis: { format: (v: number) => formatEuros(Math.round(v)), ticks: 4 },
			bars: { radius: 3, stroke: 'none', strokeWidth: 0 }
		}}
	/>
</div>
<ChartTable
	label="prévu et réel"
	columns={['Prévu', 'Réel']}
	rows={series.map((s) => ({ name: monthLabel(s.month), values: [s.planned, s.spent] }))}
/>

<style>
	.legend {
		display: flex;
		gap: var(--sp-4);
		list-style: none;
		margin: 0 0 var(--sp-2);
		padding: 0;
		font-size: var(--fs-caption);
		color: var(--text-2);
	}
	.legend li {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.swatch {
		width: 12px;
		height: 12px;
		border-radius: 3px;
	}
	.planned {
		background: var(--line-strong);
	}
	.spent {
		background: var(--s1);
	}
	.chart {
		height: 240px;
	}
</style>
