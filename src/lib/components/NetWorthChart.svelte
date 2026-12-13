<script lang="ts">
	import { areaPath, linePath, scaleSeries } from '#lib/charts.js';
	import { formatAmount } from '#lib/format.js';

	type Props = { months: string[]; values: number[] };
	let { months, values }: Props = $props();

	const box = { width: 320, height: 140, padX: 8, padTop: 12, padBottom: 12 };
	const scaled = $derived(scaleSeries(values, box));
	const last = $derived(scaled.points.at(-1));
	const short = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });
	const name = (m: string) => short.format(new Date(`${m}-01T00:00:00Z`));
	const summary = $derived(
		values.length
			? `Patrimoine de ${name(months[0])} à ${name(months.at(-1)!)} : de ${formatAmount(values[0])} à ${formatAmount(values.at(-1)!)}`
			: 'Aucune donnée'
	);
</script>

<figure>
	<svg viewBox="0 0 {box.width} {box.height}" role="img" aria-label={summary}>
		{#if scaled.zeroY !== null}
			<line class="zero" x1="0" x2={box.width} y1={scaled.zeroY} y2={scaled.zeroY} />
		{/if}
		<path class="area" d={areaPath(scaled.points, box.height - box.padBottom)} />
		<path class="line" d={linePath(scaled.points)} />
		{#each scaled.points as p, i (i)}
			<circle class="hit" cx={p.x} cy={p.y} r="9">
				<title>{name(months[i])} : {formatAmount(values[i])}</title>
			</circle>
		{/each}
		{#if last}<circle class="dot" cx={last.x} cy={last.y} r="4.5" />{/if}
	</svg>
	<figcaption>
		<span>{name(months[0])}</span>
		<span>{name(months.at(-1)!)}</span>
	</figcaption>
</figure>

<style>
	figure {
		margin: 0;
	}
	svg {
		width: 100%;
		height: auto;
		display: block;
		overflow: visible;
	}
	.line {
		fill: none;
		stroke: var(--accent);
		stroke-width: 2.5;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.area {
		fill: var(--accent);
		opacity: 0.12;
	}
	.zero {
		stroke: var(--line-strong);
		stroke-dasharray: 3 4;
	}
	.dot {
		fill: var(--accent);
		stroke: var(--bg);
		stroke-width: 2;
	}
	.hit {
		fill: transparent;
	}
	figcaption {
		display: flex;
		justify-content: space-between;
		font-size: var(--fs-label);
		color: var(--text-2);
		margin-top: var(--sp-1);
	}
</style>
