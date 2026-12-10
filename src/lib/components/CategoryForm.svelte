<script lang="ts">
	import { CATEGORY_KIND_OPTIONS } from '#lib/categories.js';
	import Button from './Button.svelte';
	import Field from './Field.svelte';
	import Segmented from './Segmented.svelte';

	type Props = {
		action: string;
		submitLabel: string;
		users: { id: string; displayName: string }[];
		/** Absent when creating: the kind can only be chosen then. */
		values?: { name: string; memberIds: string[] };
		error?: string | null;
	};
	let { action, submitLabel, users, values, error }: Props = $props();

	// svelte-ignore state_referenced_locally
	let name = $state(values?.name ?? '');
	let kind = $state('expense');
</script>

<form method="POST" {action}>
	{#if !values}
		<Segmented
			label="Type de catégorie"
			name="kind"
			options={CATEGORY_KIND_OPTIONS}
			bind:value={kind}
		/>
	{/if}
	<Field label="Nom de la catégorie" name="name" bind:value={name} maxlength={40} required />
	{#if users.length > 0}
		<fieldset>
			<legend>Partagée avec</legend>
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
