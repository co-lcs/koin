<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountCard from '#lib/components/AccountCard.svelte';
	import Amount from '#lib/components/Amount.svelte';
	import Button from '#lib/components/Button.svelte';
	import DebtList from '#lib/components/DebtList.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import TransactionRow from '#lib/components/TransactionRow.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const selected = $derived(data.accounts.find((a) => a.id === data.selectedId));
</script>

<svelte:head><title>Koin</title></svelte:head>

<main class="wide">
	{#if data.accounts.length === 0}
		<EmptyState title="Aucun compte pour l’instant">
			<p class="muted">Crée ton premier compte pour commencer à saisir des opérations.</p>
			<Button href={resolve('/comptes/nouveau')}>Créer un compte</Button>
		</EmptyState>
	{:else}
		<p class="label">Patrimoine</p>
		<Amount value={data.netWorth} size="hero" />

		<div class="carousel" role="group" aria-label="Comptes">
			{#each data.accounts as a (a.id)}
				<AccountCard
					href="{resolve('/')}?compte={a.id}"
					name={a.name}
					type={a.type}
					balance={a.balance}
					shared={a.shared}
					selected={a.id === data.selectedId}
				/>
			{/each}
		</div>

		<DebtList debts={data.debts} />

		<h2>Dernières opérations{selected ? ` · ${selected.name}` : ''}</h2>
		{#if data.transactions.length === 0}
			<EmptyState title="Aucune opération sur ce compte">
				<Button href="{resolve('/ajouter')}?compte={data.selectedId}" size="sm">Ajouter</Button>
			</EmptyState>
		{:else}
			<div class="list">
				{#each data.transactions as t (t.id)}
					<TransactionRow
						href={resolve('/operations/[id]', { id: t.id })}
						kind={t.kind}
						signed={t.signed}
						occurredOn={t.occurredOn}
						note={t.note}
						otherAccountName={t.otherAccountName}
						counterpartyName={t.counterpartyName}
						categoryLabel={t.categoryLabel}
						tags={t.tags}
						incoming={t.toAccountId === data.selectedId}
						authorName={selected?.shared ? t.authorName : null}
					/>
				{/each}
			</div>
		{/if}
	{/if}
</main>

<style>
	.label {
		margin: 0 0 4px;
		color: var(--text-2);
		font-size: var(--fs-label);
		font-weight: var(--fw-semi);
	}
	.carousel {
		display: flex;
		gap: 12px;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
		padding: 4px var(--page-pad) 6px;
		margin: var(--sp-5) calc(-1 * var(--page-pad)) 0;
		scroll-padding: 0 var(--page-pad);
	}
	h2 {
		margin-top: var(--sp-6);
	}
</style>
