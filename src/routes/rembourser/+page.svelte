<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { formatAmount } from '#lib/format.js';
	import Button from '#lib/components/Button.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Field from '#lib/components/Field.svelte';
	import Select from '#lib/components/Select.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let counterpartyId = $state(data.defaultPersonId);
	// svelte-ignore state_referenced_locally
	let amount = $state(data.defaultAmount);
	// svelte-ignore state_referenced_locally
	let accountId = $state(data.accounts[0]?.id ?? '');
	// svelte-ignore state_referenced_locally
	let date = $state(data.today);
	let note = $state('');
	// One id per form: a retried send cannot record the repayment twice.
	let id = $state('');
	onMount(() => (id = crypto.randomUUID()));
</script>

<svelte:head><title>Rembourser · Koin</title></svelte:head>

<main>
	<p><a href={resolve('/')}>← Accueil</a></p>
	<h1>Rembourser</h1>
	{#if data.people.length === 0}
		<EmptyState title="Tu ne dois rien à personne">
			<p class="muted">Les dettes apparaissent quand un autre membre avance une dépense commune.</p>
		</EmptyState>
	{:else}
		<form method="POST">
			{#if id}<input type="hidden" name="id" value={id} />{/if}
			<Select
				label="À qui"
				name="counterpartyId"
				bind:value={counterpartyId}
				options={data.people.map((p) => ({
					value: p.id,
					label: `${p.name} (tu dois ${formatAmount(p.owed)})`
				}))}
			/>
			<Field
				label="Montant (€)"
				name="amount"
				bind:value={amount}
				inputmode="decimal"
				autocomplete="off"
				required
			/>
			<Select
				label="Payé depuis le compte"
				name="accountId"
				bind:value={accountId}
				options={data.accounts.map((a) => ({ value: a.id, label: a.name }))}
			/>
			<Field label="Date" name="occurredOn" type="date" bind:value={date} required />
			<Field label="Note (facultatif)" name="note" bind:value={note} maxlength={200} />
			<p class="muted">
				Le remboursement sort de ton compte. Il ne touche pas les comptes de l’autre personne : elle
				ajoute elle-même l’entrée d’argent si elle le souhaite.
			</p>
			{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
			<Button type="submit" block>Enregistrer le remboursement</Button>
		</form>
	{/if}
</main>
