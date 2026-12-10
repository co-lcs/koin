<script lang="ts">
	import { categoryKindFor } from '#lib/categories.js';
	import Button from '#lib/components/Button.svelte';
	import Field from '#lib/components/Field.svelte';
	import Select from '#lib/components/Select.svelte';
	import TagInput from '#lib/components/TagInput.svelte';
	import { frequencyLabel, UNIT_OPTIONS, type RecurrenceUnit } from '#lib/recurrence.js';
	import type { ActionData, PageData } from './$types';

	type Props = {
		data: Extract<PageData, { readOnly: null }>;
		form: ActionData;
	};
	let { data, form }: Props = $props();
	// svelte-ignore state_referenced_locally
	const r = data.recurrence;

	let amount = $state(r.amountText);
	let accountId = $state(r.accountId);
	let toAccountId = $state(r.toAccountId ?? '');
	let categoryId = $state(r.categoryId);
	let note = $state(r.note);
	let tags = $state([...r.tags]);
	let repeat = $state<string>(r.unit);
	let every = $state(String(r.every));
	let nextOn = $state(r.nextOn);
	let endOn = $state(r.endOn);

	// svelte-ignore state_referenced_locally
	const accountOptions = data.accounts.map((a) => ({ value: a.id, label: a.name }));
	const destinations = $derived(accountOptions.filter((a) => a.value !== accountId));
	$effect(() => {
		if (!destinations.some((a) => a.value === toAccountId))
			toAccountId = destinations[0]?.value ?? '';
	});
	// svelte-ignore state_referenced_locally
	const categoryOptions = [
		{ value: '', label: 'Sans catégorie' },
		...(r.categoryId === 'keep' ? [{ value: 'keep', label: 'Catégorie privée (inchangée)' }] : []),
		...data.categories
			.filter((c) => c.kind === categoryKindFor(r.kind))
			.map((c) => ({ value: c.id, label: c.label }))
	];
</script>

<form method="POST" action="?/update">
	<input type="hidden" name="kind" value={r.kind} />
	<Field
		label="Montant (€)"
		name="amount"
		bind:value={amount}
		inputmode="decimal"
		autocomplete="off"
		required
	/>
	<Select label="Compte" name="accountId" bind:value={accountId} options={accountOptions} />
	{#if r.kind === 'transfer'}
		<Select
			label="Vers le compte"
			name="toAccountId"
			bind:value={toAccountId}
			options={destinations}
		/>
	{/if}
	{#if r.kind !== 'transfer' || categoryOptions.length > 1}
		<Select label="Catégorie" name="categoryId" bind:value={categoryId} options={categoryOptions} />
	{/if}
	<Field label="Note (facultatif)" name="note" bind:value={note} maxlength={200} />
	{#if r.kind !== 'transfer'}
		<TagInput bind:tags suggestions={data.tagSuggestions} />
	{/if}
	<Select label="Répéter" name="repeat" bind:value={repeat} options={UNIT_OPTIONS} />
	<Field
		label="Intervalle"
		name="every"
		type="number"
		min="1"
		max="60"
		bind:value={every}
		hint={frequencyLabel(repeat as RecurrenceUnit, Number(every) || 1)}
		required
	/>
	<Field label="Prochaine échéance" name="occurredOn" type="date" bind:value={nextOn} required />
	<Field label="Fin (facultatif)" name="endOn" type="date" bind:value={endOn} />
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<Button type="submit" block>Enregistrer</Button>
</form>
