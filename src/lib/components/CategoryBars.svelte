<script lang="ts">
	import { barPercent } from '#lib/charts.js';
	import Amount from './Amount.svelte';

	type Props = { items: { key: string; label: string; total: number }[] };
	let { items }: Props = $props();
	const max = $derived(Math.max(0, ...items.map((i) => i.total)));
	const sum = $derived(items.reduce((n, i) => n + i.total, 0));
</script>

<ul>
	{#each items as item (item.key)}
		<li>
			<div class="head">
				<span>{item.label}</span>
				<Amount value={item.total} size="s" />
			</div>
			<div class="track" aria-hidden="true">
				<i style:width="{barPercent(item.total, max)}%"></i>
			</div>
			<span class="share">{Math.round((item.total / sum) * 100)} %</span>
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--sp-3);
	}
	.head {
		display: flex;
		justify-content: space-between;
		gap: var(--sp-3);
		font-weight: var(--fw-semi);
	}
	.track {
		height: 8px;
		border-radius: var(--r-pill);
		background: var(--line);
		margin-top: 6px;
		overflow: hidden;
	}
	.track i {
		display: block;
		height: 100%;
		background: var(--accent);
		border-radius: var(--r-pill);
	}
	.share {
		font-size: var(--fs-label);
		color: var(--text-2);
	}
</style>
