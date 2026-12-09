<script lang="ts">
	import { ACCOUNT_TYPE_OPTIONS } from '#lib/accounts.js';
	import { formatInput } from '#lib/format.js';
	import Button from './Button.svelte';
	import Field from './Field.svelte';
	import Select from './Select.svelte';

	type Props = {
		action: string;
		submitLabel: string;
		users: { id: string; displayName: string }[];
		values?: { name: string; type: string; initialBalance: number; memberIds: string[] };
		error?: string | null;
	};
	let { action, submitLabel, users, values, error }: Props = $props();

	// svelte-ignore state_referenced_locally
	let name = $state(values?.name ?? '');
	// svelte-ignore state_referenced_locally
	let type = $state(values?.type ?? 'checking');
	// svelte-ignore state_referenced_locally
	let balance = $state(values ? formatInput(values.initialBalance) : '');
	const types = ACCOUNT_TYPE_OPTIONS.map(({ value, label }) => ({ value, label }));
</script>

<form method="POST" {action}>
	<Field label="Nom du compte" name="name" bind:value={name} maxlength={60} required />
	<Select label="Type" name="type" bind:value={type} options={types} />
	<Field
		label="Solde initial (€)"
		name="initialBalance"
		bind:value={balance}
		inputmode="decimal"
		autocomplete="off"
		hint="Le solde du compte aujourd’hui. Il peut être négatif."
	/>
	{#if users.length > 0}
		<fieldset>
			<legend>Partagé avec</legend>
			{#each users as u (u.id)}
				<label class="inline">
					<input
						type="checkbox"
						name="memberIds"
						value={u.id}
						checked={values?.memberIds.includes(u.id)}
					/>
					{u.displayName}
				</label>
			{/each}
		</fieldset>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<Button type="submit" block>{submitLabel}</Button>
</form>

<style>
	fieldset {
		border: 1.5px solid var(--line);
		border-radius: var(--r-m);
		padding: var(--sp-3) var(--sp-4);
		display: grid;
		gap: var(--sp-2);
	}
	legend {
		font-size: var(--fs-label);
		font-weight: var(--fw-semi);
		color: var(--text-2);
		padding: 0 6px;
	}
</style>
