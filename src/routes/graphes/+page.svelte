<script lang="ts">
	import { resolve } from '$app/paths';
	import Amount from '#lib/components/Amount.svelte';
	import CategoryBars from '#lib/components/CategoryBars.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import NetWorthChart from '#lib/components/NetWorthChart.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const total = $derived(data.categories.reduce((n, c) => n + c.total, 0));
</script>

<svelte:head><title>Graphes · Koin</title></svelte:head>

<main>
	<h1>Graphes</h1>
	<nav class="month" aria-label="Mois">
		<a href="{resolve('/graphes')}?mois={data.previous}" aria-label="Mois précédent">‹</a>
		<h2>{data.label}</h2>
		{#if data.next}
			<a href="{resolve('/graphes')}?mois={data.next}" aria-label="Mois suivant">›</a>
		{:else}
			<span class="gap" aria-hidden="true"></span>
		{/if}
	</nav>

	<section aria-labelledby="net-worth">
		<h2 id="net-worth">Patrimoine sur 12 mois</h2>
		<p><Amount value={data.values.at(-1) ?? 0} size="xl" /></p>
		<NetWorthChart months={data.months} values={data.values} />
	</section>

	<section aria-labelledby="by-category">
		<h2 id="by-category">Dépenses par catégorie</h2>
		{#if data.categories.length === 0}
			<EmptyState title="Aucune dépense ce mois-ci" />
		{:else}
			<p class="muted">Total <Amount value={total} size="s" /></p>
			<CategoryBars items={data.categories} />
		{/if}
	</section>
</main>

<style>
	section {
		margin-top: var(--sp-6);
	}
	.month {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.month h2 {
		margin: 0;
		font-size: var(--fs-title);
	}
	.month a,
	.gap {
		width: var(--hit);
		height: var(--hit);
		display: grid;
		place-items: center;
		font-size: 1.6rem;
		text-decoration: none;
		color: var(--text);
	}
</style>
