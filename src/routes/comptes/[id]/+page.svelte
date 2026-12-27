<script lang="ts">
	import { resolve } from '$app/paths';
	import { accountTypeLabel } from '#lib/accounts.js';
	import AccountForm from '#lib/components/AccountForm.svelte';
	import Amount from '#lib/components/Amount.svelte';
	import Button from '#lib/components/Button.svelte';
	import DebtList from '#lib/components/DebtList.svelte';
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
	{#if a.shared}<DebtList debts={data.debts} />{/if}

	{#if a.isOwner}
		<h2>Modifier</h2>
		{#key a.id}
			<AccountForm
				action="?/update"
				submitLabel="Enregistrer"
				users={data.users}
				self={data.user!}
				values={{
					name: a.name,
					type: a.type,
					initialBalance: a.initialBalance,
					memberIds: a.members.filter((m) => m.id !== data.user!.id).map((m) => m.id),
					percents: Object.fromEntries(a.members.map((m) => [m.id, m.percent]))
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
