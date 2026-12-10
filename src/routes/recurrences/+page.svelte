<script lang="ts">
	import { resolve } from '$app/paths';
	import Amount from '#lib/components/Amount.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { frequencyLabel } from '#lib/recurrence.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const dateFmt = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' });
	const next = (r: (typeof data.recurrences)[number]) =>
		r.finished
			? 'terminée'
			: r.suspended
				? 'suspendue'
				: `prochaine le ${dateFmt.format(new Date(`${r.nextOn}T12:00:00`))}`;
</script>

<svelte:head><title>Récurrences · Koin</title></svelte:head>

<main>
	<p><a href={resolve('/comptes')}>← Comptes</a></p>
	<h1>Récurrences</h1>

	{#if data.recurrences.length === 0}
		<EmptyState title="Aucune récurrence">
			<p class="muted">Pour en créer une, choisis « Répéter » en ajoutant une opération.</p>
		</EmptyState>
	{/if}
	<ul>
		{#each data.recurrences as r (r.id)}
			<li>
				<a href={resolve('/recurrences/[id]', { id: r.id })}>
					<span class="txt">
						<span class="title">{r.title}</span>
						<span class="sub">{frequencyLabel(r.unit, r.every)} · {next(r)}</span>
						<span class="sub">{r.accounts}</span>
					</span>
					<Amount value={r.signed} size="m" signed tone={r.signed > 0 ? 'pos' : 'neutral'} />
				</a>
			</li>
		{/each}
	</ul>
</main>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		border-top: 1px solid var(--line);
	}
	a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
		min-height: 60px;
		padding: 8px 0;
		color: var(--text);
		text-decoration: none;
	}
	.txt {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.title {
		font-weight: var(--fw-medium);
	}
	.sub {
		font-size: var(--fs-caption);
		color: var(--text-3);
	}
</style>
