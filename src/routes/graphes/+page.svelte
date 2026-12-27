<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { PERIOD_OPTIONS } from '#lib/reports.js';
	import Button from '#lib/components/Button.svelte';
	import BudgetChart from '#lib/components/charts/BudgetChart.svelte';
	import CashflowChart from '#lib/components/charts/CashflowChart.svelte';
	import CategoryChart from '#lib/components/charts/CategoryChart.svelte';
	import NetWorthChart from '#lib/components/charts/NetWorthChart.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Field from '#lib/components/Field.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let period = $state(data.period);
	// svelte-ignore state_referenced_locally
	let from = $state(data.exportFrom);
	// svelte-ignore state_referenced_locally
	let to = $state(data.exportTo);

	const hasBudget = $derived(data.budget.series.some((s) => s.planned > 0));
	const exportHref = $derived(`${resolve('/export')}?du=${from}&au=${to}`);

	function choose(value: string) {
		const query = new URLSearchParams({ periode: value });
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, query only
		void goto(`${resolve('/graphes')}?${query}`, { reset: false, replace: true });
	}
</script>

<svelte:head><title>Graphes · Koin</title></svelte:head>

<main class="wide">
	<h1>Graphes</h1>
	<Segmented label="Période" options={PERIOD_OPTIONS} bind:value={period} onchange={choose} />

	<section aria-labelledby="h-net">
		<h2 id="h-net">Patrimoine</h2>
		<NetWorthChart points={data.netWorth} />
	</section>

	<section aria-labelledby="h-cat">
		<h2 id="h-cat">Dépenses par catégorie</h2>
		{#if data.categories.length === 0}
			<EmptyState title="Aucune dépense sur cette période" />
		{:else}
			<CategoryChart slices={data.categories} />
		{/if}
	</section>

	<section aria-labelledby="h-bud">
		<h2 id="h-bud">Prévu et réel</h2>
		{#if !hasBudget}
			<EmptyState title="Pas encore de budget">
				<p class="muted">Alloue un montant à tes enveloppes pour comparer le prévu et le réel.</p>
				<Button href={resolve('/enveloppes')} size="sm">Voir les enveloppes</Button>
			</EmptyState>
		{:else}
			<BudgetChart series={data.budget.series} />
		{/if}
	</section>

	<section aria-labelledby="h-flow">
		<h2 id="h-flow">Où va l’argent</h2>
		{#if data.flow.links.length === 0}
			<EmptyState title="Aucun mouvement sur cette période" />
		{:else}
			<CashflowChart flow={data.flow} />
		{/if}
	</section>

	<section aria-labelledby="h-export">
		<h2 id="h-export">Exporter</h2>
		<p class="muted">
			Toutes tes opérations visibles entre deux dates, dans un fichier CSV pour un tableur.
		</p>
		<div class="dates">
			<Field label="Du" name="du" type="date" bind:value={from} />
			<Field label="Au" name="au" type="date" bind:value={to} />
		</div>
		<Button href={exportHref} data-sveltekit-reload block>Télécharger le CSV</Button>
	</section>
</main>

<style>
	section {
		margin-top: var(--sp-6);
	}
	.dates {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--sp-3);
		margin-bottom: var(--sp-3);
	}
</style>
