<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { KIND_OPTIONS, parseCents } from '#lib/accounts.js';
	import { categoryKindFor } from '#lib/categories.js';
	import Amount from '#lib/components/Amount.svelte';
	import Button from '#lib/components/Button.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Field from '#lib/components/Field.svelte';
	import Keypad from '#lib/components/Keypad.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import Select from '#lib/components/Select.svelte';
	import TagInput from '#lib/components/TagInput.svelte';
	import { frequencyLabel, UNIT_OPTIONS, type RecurrenceUnit } from '#lib/recurrence.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let kind = $state('expense');
	let typed = $state('');
	// svelte-ignore state_referenced_locally
	let accountId = $state(data.defaultAccountId);
	let toAccountId = $state('');
	// svelte-ignore state_referenced_locally
	let date = $state(data.today);
	let note = $state('');
	// One id per form: a retried send cannot create the operation twice.
	let id = $state('');
	onMount(() => (id = crypto.randomUUID()));

	const cents = $derived(parseCents(typed) ?? 0);
	const destinations = $derived(data.accounts.filter((a) => a.id !== accountId));
	let split = $state('shared');
	const isSharedAccount = $derived(
		(data.accounts.find((a) => a.id === accountId)?.memberIds.length ?? 0) > 1
	);
	let categoryId = $state('');
	let tags = $state<string[]>([]);
	let repeat = $state('');
	let every = $state('1');
	const categoryOptions = $derived(data.categories.filter((c) => c.kind === categoryKindFor(kind)));
	$effect(() => {
		if (!categoryOptions.some((c) => c.id === categoryId)) categoryId = '';
	});
	// On a shared account, warn when some members would not see the chosen category.
	const hiddenFromSome = $derived.by(() => {
		const category = categoryOptions.find((c) => c.id === categoryId);
		const account = data.accounts.find((a) => a.id === accountId);
		return !!category && !!account?.memberIds.some((id) => !category.memberIds.includes(id));
	});
	// Keep the destination valid when the source changes.
	$effect(() => {
		if (!destinations.some((a) => a.id === toAccountId)) toAccountId = destinations[0]?.id ?? '';
	});
</script>

<svelte:head><title>Ajouter · Koin</title></svelte:head>

<main>
	{#if data.accounts.length === 0}
		<EmptyState title="Crée d’abord un compte">
			<Button href={resolve('/comptes/nouveau')}>Créer un compte</Button>
		</EmptyState>
	{:else}
		<h1>Ajouter</h1>
		<form method="POST">
			{#if id}<input type="hidden" name="id" value={id} />{/if}
			<Segmented label="Type d’opération" name="kind" options={KIND_OPTIONS} bind:value={kind} />

			<div class="amount" aria-live="polite">
				<Amount value={cents} size="xl" />
				<input type="hidden" name="amount" value={typed} />
			</div>
			<Keypad bind:value={typed} />

			<Select
				label={kind === 'transfer' ? 'Depuis le compte' : 'Compte'}
				name="accountId"
				bind:value={accountId}
				options={data.accounts.map((a) => ({ value: a.id, label: a.name }))}
			/>
			{#if kind === 'transfer'}
				{#if destinations.length === 0}
					<p class="error" role="alert">Il faut un second compte pour faire un virement.</p>
				{:else}
					<Select
						label="Vers le compte"
						name="toAccountId"
						bind:value={toAccountId}
						options={destinations.map((a) => ({ value: a.id, label: a.name }))}
					/>
				{/if}
			{/if}
			{#if kind !== 'transfer' || categoryOptions.length > 0}
				<Select
					label="Catégorie"
					name="categoryId"
					bind:value={categoryId}
					options={[
						{ value: '', label: 'Sans catégorie' },
						...categoryOptions.map((c) => ({ value: c.id, label: c.label }))
					]}
				/>
				{#if hiddenFromSome}
					<p class="muted">Les autres membres du compte ne verront pas cette catégorie.</p>
				{/if}
				<p class="muted"><a href={resolve('/categories')}>Gérer les catégories</a></p>
			{/if}
			{#if kind === 'expense' && isSharedAccount}
				<Select
					label="Répartition"
					name="split"
					bind:value={split}
					options={[
						{ value: 'shared', label: 'Partagée entre les membres' },
						{ value: 'solo', label: 'Pour moi seul(e)' }
					]}
				/>
			{/if}
			<Field label="Note (facultatif)" name="note" bind:value={note} maxlength={200} />
			{#if kind !== 'transfer'}
				<TagInput bind:tags suggestions={data.tagSuggestions} />
			{/if}
			<Field label="Date" name="occurredOn" type="date" bind:value={date} required />
			<Select
				label="Répéter"
				name="repeat"
				bind:value={repeat}
				options={[{ value: '', label: 'Jamais' }, ...UNIT_OPTIONS]}
			/>
			{#if repeat}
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
				{#if date > data.today}
					<p class="muted">La première opération sera créée à cette date.</p>
				{/if}
			{/if}

			{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
			<Button type="submit" block disabled={cents === 0 || (kind === 'transfer' && !toAccountId)}>
				Enregistrer
			</Button>
		</form>
	{/if}
</main>

<style>
	.amount {
		text-align: center;
		padding: var(--sp-4) 0 var(--sp-2);
	}
</style>
