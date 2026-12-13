<script lang="ts">
	import { resolve } from '$app/paths';
	import Amount from '#lib/components/Amount.svelte';
	import CategoryBars from '#lib/components/CategoryBars.svelte';
	import PlannedVsActual from '#lib/components/PlannedVsActual.svelte';
	import SankeyChart from '#lib/components/SankeyChart.svelte';
	import EnvelopeYearChart from '#lib/components/EnvelopeYearChart.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import NetWorthChart from '#lib/components/NetWorthChart.svelte';
	import { OFTEN_OVER_MIN } from '#lib/budget.js';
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

	<section aria-labelledby="flows">
		<h2 id="flows">D’où vient l’argent, où il va</h2>
		{#if data.flows.income.length + data.flows.expenses.length + data.flows.savings.length === 0}
			<EmptyState title="Aucun mouvement ce mois-ci" />
		{:else}
			<SankeyChart {...data.flows} />
		{/if}
	</section>

	<section aria-labelledby="planned-actual">
		<h2 id="planned-actual">Prévu et réel · {data.closed ? 'mois clos' : 'mois en cours'}</h2>
		{#if data.monthRows.length === 0}
			<EmptyState title="Aucune enveloppe active ce mois-ci" />
		{:else}
			<PlannedVsActual rows={data.monthRows} closed={data.closed} />
		{/if}
	</section>

	<section aria-labelledby="by-envelope">
		<h2 id="by-envelope">Enveloppes sur 12 mois</h2>
		{#if data.budgets.length > 1}
			<nav class="pills" aria-label="Budget">
				{#each data.budgets as b (b.key)}
					<a
						href="{resolve('/graphes')}?mois={data.month}&budget={encodeURIComponent(b.key)}"
						aria-current={b.key === data.budget ? 'page' : undefined}
					>
						{b.label}
					</a>
				{/each}
			</nav>
		{/if}
		{#if !data.selected}
			<EmptyState title="Aucune enveloppe">
				<p class="muted">Crée des enveloppes pour suivre le prévu et le dépensé mois par mois.</p>
			</EmptyState>
		{:else}
			{#if data.often.length > 0}
				<div class="often">
					<h3>Dépassent souvent</h3>
					<p class="muted">Au moins {OFTEN_OVER_MIN} mois sur {data.oftenOf}.</p>
					<ul>
						{#each data.often as o (o.id)}
							<li>
								<a
									href="{resolve('/graphes')}?mois={data.month}&budget={encodeURIComponent(
										data.budget
									)}&enveloppe={o.id}"
								>
									{o.name} <span class="muted">{o.over} mois</span>
								</a>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			<nav class="pills" aria-label="Enveloppe">
				{#each data.envelopes as e (e.id)}
					<a
						href="{resolve('/graphes')}?mois={data.month}&budget={encodeURIComponent(
							data.budget
						)}&enveloppe={e.id}"
						aria-current={e.id === data.selected.id ? 'page' : undefined}
					>
						{e.name}
					</a>
				{/each}
			</nav>
			{#key data.selected.id}
				<EnvelopeYearChart
					name={data.selected.name}
					kind={data.selected.kind}
					rows={data.selected.rows}
				/>
			{/key}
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
	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
		margin: var(--sp-3) 0;
	}
	.pills a {
		min-height: var(--hit);
		display: inline-flex;
		align-items: center;
		padding: 0 16px;
		border-radius: var(--r-pill);
		border: 1.5px solid var(--line);
		color: var(--text-2);
		text-decoration: none;
	}
	.pills a[aria-current='page'] {
		border-color: var(--accent);
		color: var(--text);
		font-weight: var(--fw-semi);
	}
	.often {
		border: 1.5px solid var(--warn);
		border-radius: var(--r-m);
		padding: var(--sp-3) var(--sp-4);
		margin-bottom: var(--sp-3);
	}
	.often h3 {
		margin: 0;
	}
	.often ul {
		list-style: none;
		margin: var(--sp-2) 0 0;
		padding: 0;
		display: grid;
		gap: var(--sp-2);
	}
	.often a {
		color: var(--text);
	}
</style>
