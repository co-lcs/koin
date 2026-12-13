<script lang="ts">
	import { resolve } from '$app/paths';
	import { accountTypeLabel } from '#lib/accounts.js';
	import AccountForm from '#lib/components/AccountForm.svelte';
	import Amount from '#lib/components/Amount.svelte';
	import Button from '#lib/components/Button.svelte';
	import { formatInput } from '#lib/format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const a = $derived(data.account);
</script>

<svelte:head><title>{a.name} · Koin</title></svelte:head>

<main>
	<p><a href={resolve('/comptes')}>← Comptes</a></p>
	<h1>{a.name}</h1>
	<p class="muted">
		{accountTypeLabel(a.type)}{a.archived ? ' · archivé' : ''}
		{#if a.shared}· partagé avec {a.members.map((m) => m.displayName).join(', ')}{/if}
	</p>
	<Amount value={a.balance} size="xl" />

	{#if data.sharing}
		{@const sh = data.sharing}
		<section aria-labelledby="who-owes">
			<h2 id="who-owes">Qui doit quoi</h2>
			{#if sh.suggestions.length === 0}
				<p class="muted">Tout est réglé.</p>
			{:else}
				<ul class="debts">
					{#each sh.suggestions as d (d.from + d.to)}
						<li>
							<span>{d.fromName} doit <Amount value={d.amount} size="m" /> à {d.toName}</span>
							<form method="POST" action="?/settle">
								<input type="hidden" name="fromUserId" value={d.from} />
								<input type="hidden" name="toUserId" value={d.to} />
								<input type="hidden" name="amount" value={formatInput(d.amount)} />
								<input type="hidden" name="occurredOn" value={data.today} />
								<Button type="submit" variant="ghost">Marquer remboursé</Button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
			{#if form?.settleError}<p class="error" role="alert">{form.settleError}</p>{/if}
			{#if sh.history.length > 0}
				<h3>Remboursements</h3>
				<ul class="debts">
					{#each sh.history as h (h.id)}
						<li>
							<span>
								{h.fromName} → {h.toName} · <Amount value={h.amount} size="s" />
								<span class="muted">· {h.occurredOn}</span>
							</span>
							<form method="POST" action="?/unsettle">
								<input type="hidden" name="id" value={h.id} />
								<Button type="submit" variant="ghost">Annuler</Button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	{#if a.isOwner}
		<h2>Modifier</h2>
		{#key a.id}
			<AccountForm
				action="?/update"
				submitLabel="Enregistrer"
				users={data.users}
				values={{
					name: a.name,
					type: a.type,
					initialBalance: a.initialBalance,
					memberIds: a.members.map((m) => m.id)
				}}
				error={form?.error}
			/>
		{/key}
		<form method="POST" action="?/archive">
			<input type="hidden" name="archived" value={a.archived ? '0' : '1'} />
			<Button type="submit" variant="ghost" block>
				{a.archived ? 'Désarchiver' : 'Archiver le compte'}
			</Button>
		</form>
		{#if !a.archived}
			<p class="muted">
				Un compte archivé disparaît de l’accueil et de la saisie ; ses opérations sont conservées.
			</p>
		{/if}
	{:else}
		<p class="muted">Seul le propriétaire peut modifier ce compte.</p>
	{/if}
</main>

<style>
	.debts {
		list-style: none;
		padding: 0;
		display: grid;
		gap: var(--sp-2);
	}
	.debts li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
	}
</style>
