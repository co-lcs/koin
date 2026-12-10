<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountCard from '#lib/components/AccountCard.svelte';
	import Button from '#lib/components/Button.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Comptes · Koin</title></svelte:head>

<main class="wide">
	<div class="head">
		<h1>Comptes</h1>
		<Button href={resolve('/comptes/nouveau')} size="sm">Nouveau compte</Button>
	</div>

	{#if data.active.length === 0}
		<EmptyState title="Aucun compte">
			<p class="muted">Un compte regroupe des opérations : courant, livret, espèces…</p>
		</EmptyState>
	{/if}
	<div class="grid">
		{#each data.active as a (a.id)}
			<AccountCard
				href={resolve('/comptes/[id]', { id: a.id })}
				name={a.name}
				type={a.type}
				balance={a.balance}
				shared={a.shared}
			/>
		{/each}
	</div>

	<p><a href={resolve('/recurrences')}>Récurrences</a></p>

	{#if data.archived.length > 0}
		<h2>Archivés</h2>
		<div class="grid">
			{#each data.archived as a (a.id)}
				<AccountCard
					href={resolve('/comptes/[id]', { id: a.id })}
					name={a.name}
					type={a.type}
					balance={a.balance}
					shared={a.shared}
				/>
			{/each}
		</div>
	{/if}
</main>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
		margin-bottom: var(--sp-4);
	}
	h1 {
		margin: 0;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 12px;
	}
	.grid :global(.acard) {
		width: auto;
	}
</style>
