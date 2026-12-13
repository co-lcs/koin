<script lang="ts">
	import { KIND_OPTIONS } from '#lib/accounts.js';
	import { categoryKindFor } from '#lib/categories.js';
	import Button from '#lib/components/Button.svelte';
	import { parseCents } from '#lib/accounts.js';
	import Field from '#lib/components/Field.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import Select from '#lib/components/Select.svelte';
	import SplitFields from '#lib/components/SplitFields.svelte';
	import TagInput from '#lib/components/TagInput.svelte';
	import type { ActionData, PageData } from './$types';

	type Props = {
		data: Extract<PageData, { readOnly: null }>;
		form: ActionData;
	};
	let { data, form }: Props = $props();
	// svelte-ignore state_referenced_locally
	const t = data.transaction;

	let kind = $state<string>(t.kind);
	let amount = $state(t.amountText);
	let accountId = $state(t.accountId);
	let toAccountId = $state(t.toAccountId ?? '');
	let date = $state(t.occurredOn);
	let note = $state(t.note);
	let tags = $state([...t.tags]);
	let categoryId = $state(t.categoryId);
	const categoryOptions = $derived([
		{ value: '', label: 'Sans catégorie' },
		...(t.categoryId === 'keep' && kind === t.kind
			? [{ value: 'keep', label: 'Catégorie privée (inchangée)' }]
			: []),
		...data.categories
			.filter((c) => c.kind === categoryKindFor(kind))
			.map((c) => ({ value: c.id, label: c.label }))
	]);
	$effect(() => {
		if (!categoryOptions.some((c) => c.value === categoryId)) categoryId = '';
	});
	// svelte-ignore state_referenced_locally
	const accountOptions = data.accounts.map((a) => ({ value: a.id, label: a.name }));
	const members = $derived(data.accounts.find((a) => a.id === accountId)?.members ?? []);
	const cents = $derived(parseCents(amount) ?? 0);
	const destinations = $derived(accountOptions.filter((a) => a.value !== accountId));
	$effect(() => {
		if (!destinations.some((a) => a.value === toAccountId))
			toAccountId = destinations[0]?.value ?? '';
	});
</script>

<form method="POST" action="?/update">
	<Segmented label="Type d’opération" name="kind" options={KIND_OPTIONS} bind:value={kind} />
	<Field
		label="Montant (€)"
		name="amount"
		bind:value={amount}
		inputmode="decimal"
		autocomplete="off"
		required
	/>
	<Select label="Compte" name="accountId" bind:value={accountId} options={accountOptions} />
	{#if kind === 'transfer'}
		<Select
			label="Vers le compte"
			name="toAccountId"
			bind:value={toAccountId}
			options={destinations}
		/>
	{/if}
	{#if kind !== 'transfer' || categoryOptions.length > 1}
		<Select label="Catégorie" name="categoryId" bind:value={categoryId} options={categoryOptions} />
	{/if}
	{#if kind === 'expense' && members.length > 1}
		{#key accountId}
			<SplitFields
				{members}
				{cents}
				me={data.me}
				initial={accountId === t.accountId ? data.split : null}
			/>
		{/key}
	{/if}
	<Field label="Note (facultatif)" name="note" bind:value={note} maxlength={200} />
	{#if kind !== 'transfer'}
		<TagInput bind:tags suggestions={data.tagSuggestions} />
	{/if}
	<Field label="Date" name="occurredOn" type="date" bind:value={date} required />
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<Button type="submit" block>Enregistrer</Button>
</form>
<form method="POST" action="?/delete">
	<Button type="submit" variant="ghost" block>Supprimer l’opération</Button>
</form>
