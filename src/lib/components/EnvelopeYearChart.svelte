<script lang="ts">
	import { yearColumns } from '#lib/charts.js';
	import { formatAmount } from '#lib/format.js';

	type Props = {
		name: string;
		kind: 'expense' | 'savings';
		rows: { month: string; planned: number; spent: number }[];
	};
	let { name, kind, rows }: Props = $props();

	const box = { width: 320, height: 150, padX: 4, padTop: 10, padBottom: 22 };
	const columns = $derived(yearColumns(rows, box, kind === 'expense'));
	const long = new Intl.DateTimeFormat('fr-FR', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const initial = new Intl.DateTimeFormat('fr-FR', { month: 'narrow', timeZone: 'UTC' });
	const at = (m: string) => new Date(`${m}-01T00:00:00Z`);
	const label = (r: Props['rows'][number]) =>
		`${long.format(at(r.month))} : ${
			r.planned > 0 ? `prévu ${formatAmount(r.planned)}` : 'rien de prévu'
		}, ${kind === 'savings' ? 'mis de côté' : 'dépensé'} ${formatAmount(r.spent)}`;
	const id = $props.id();
</script>

<figure>
	<svg viewBox="0 0 {box.width} {box.height}" role="group" aria-label="{name} sur 12 mois">
		<defs>
			<pattern
				id="{id}-hatch"
				width="5"
				height="5"
				patternUnits="userSpaceOnUse"
				patternTransform="rotate(45)"
			>
				<rect width="5" height="5" class="hatch-bg" />
				<line x1="0" y1="0" x2="0" y2="5" class="hatch-line" />
			</pattern>
		</defs>
		<line
			class="base"
			x1="0"
			x2={box.width}
			y1={box.height - box.padBottom}
			y2={box.height - box.padBottom}
		/>
		{#each columns as c, i (rows[i].month)}
			<!-- Focusable so the details can be read from the keyboard and by touch. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<g tabindex="0" role="img" aria-label={label(rows[i])}>
				<title>{label(rows[i])}</title>
				<rect class="focus" x={c.x - 3} y="0" width={c.width + 6} height={box.height} />
				{#if c.withinHeight > 0}
					<rect
						class="bar"
						x={c.x}
						y={c.withinTop}
						width={c.width}
						height={c.withinHeight}
						rx="2"
					/>
				{/if}
				{#if c.overHeight > 0}
					<rect
						class="over"
						x={c.x}
						y={c.overTop}
						width={c.width}
						height={c.overHeight}
						rx="2"
						fill="url(#{id}-hatch)"
					/>
				{/if}
				{#if c.dotY !== null}
					<circle class="dot" cx={c.x + c.width / 2} cy={c.dotY} r="3.5" />
				{/if}
				<text class="month" x={c.x + c.width / 2} y={box.height - 6} text-anchor="middle">
					{initial.format(at(rows[i].month))}
				</text>
			</g>
		{/each}
	</svg>
	<figcaption>
		<span><i class="key bar-key"></i>{kind === 'savings' ? 'Mis de côté' : 'Dépensé'}</span>
		<span><i class="key dot-key"></i>Prévu</span>
		{#if kind === 'expense'}<span><i class="key over-key"></i>Au-dessus du prévu</span>{/if}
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
	}
	.base {
		stroke: var(--line-strong);
	}
	.bar {
		fill: var(--accent);
	}
	.over {
		stroke: var(--warn);
		stroke-width: 1;
	}
	.hatch-bg {
		fill: var(--surface);
	}
	.hatch-line {
		stroke: var(--warn);
		stroke-width: 2;
	}
	.dot {
		fill: var(--text);
		stroke: var(--bg);
		stroke-width: 1.5;
	}
	.month {
		font-size: 9px;
		fill: var(--text-2);
	}
	.focus {
		fill: transparent;
	}
	g:focus-visible {
		outline: none;
	}
	g:focus-visible .focus,
	g:hover .focus {
		fill: var(--line);
		opacity: 0.5;
	}
	figcaption {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-3);
		font-size: var(--fs-label);
		color: var(--text-2);
		margin-top: var(--sp-2);
	}
	.key {
		display: inline-block;
		width: 10px;
		height: 10px;
		margin-right: 6px;
		vertical-align: baseline;
	}
	.bar-key {
		background: var(--accent);
		border-radius: 2px;
	}
	.dot-key {
		background: var(--text);
		border-radius: 50%;
	}
	.over-key {
		border: 1px solid var(--warn);
		background: repeating-linear-gradient(45deg, var(--warn) 0 2px, transparent 2px 5px);
		border-radius: 2px;
	}
</style>
