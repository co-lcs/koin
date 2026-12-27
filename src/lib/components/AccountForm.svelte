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
		/** The signed-in owner, who always takes part in the split. */
		self: { id: string; displayName: string };
		values?: {
			name: string;
			type: string;
			initialBalance: number;
			memberIds: string[];
			/** Percent per member id, null when the account splits equally. */
			percents?: Record<string, number | null>;
		};
		error?: string | null;
	};
	let { action, submitLabel, users, self, values, error }: Props = $props();

	// svelte-ignore state_referenced_locally
	let name = $state(values?.name ?? '');
	// svelte-ignore state_referenced_locally
	let type = $state(values?.type ?? 'checking');
	// svelte-ignore state_referenced_locally
	let balance = $state(values ? formatInput(values.initialBalance) : '');
	// svelte-ignore state_referenced_locally
	let selected = $state<string[]>([...(values?.memberIds ?? [])]);
	// One entry per person, empty by default: a bound field needs a string, never undefined.
	let percents = $state<Record<string, string>>(
		// svelte-ignore state_referenced_locally
		Object.fromEntries(
			[self, ...users].map((u) => {
				const p = values?.percents?.[u.id];
				return [u.id, p === null || p === undefined ? '' : String(p)];
			})
		)
	);
	const participants = $derived([self, ...users.filter((u) => selected.includes(u.id))]);
	const total = $derived(participants.reduce((sum, u) => sum + (Number(percents[u.id]) || 0), 0));
	const anyPercent = $derived(participants.some((u) => (percents[u.id] ?? '') !== ''));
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
					<input type="checkbox" name="memberIds" value={u.id} bind:group={selected} />
					{u.displayName}
				</label>
			{/each}
		</fieldset>
	{/if}
	{#if selected.length > 0}
		<fieldset>
			<legend>Part des dépenses communes</legend>
			{#each participants as u (u.id)}
				<Field
					label="{u.displayName} (%)"
					name="share_{u.id}"
					bind:value={percents[u.id]}
					type="number"
					min="0"
					max="100"
					step="1"
					inputmode="numeric"
				/>
			{/each}
			<p class="muted">
				{#if !anyPercent}
					Laisse vide pour partager à parts égales.
				{:else}
					Total : {total} %{total === 100 ? '' : ' (il doit faire 100 %)'}
				{/if}
			</p>
		</fieldset>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<Button type="submit" block disabled={anyPercent && total !== 100}>{submitLabel}</Button>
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
