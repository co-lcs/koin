<script lang="ts">
	import { parseCents } from '#lib/accounts.js';
	import { formatInput } from '#lib/format.js';
	import { computeShares, parsePercent, type Share } from '#lib/sharing.js';
	import Amount from './Amount.svelte';
	import Select from './Select.svelte';

	type Props = {
		/** Members of the chosen account; the parent only shows this for two or more. */
		members: { id: string; name: string }[];
		/** Amount of the expense, in cents. */
		cents: number;
		/** Current user, who pays by default. */
		me: string;
		/** The saved split when editing; omitted when adding. */
		initial?: { paidBy: string | null; shares: Share[] } | null;
	};
	let { members, cents, me, initial = null }: Props = $props();

	const everyone = () => members.map((m) => ({ userId: m.id, value: 0 }));
	/** An existing split is « equal » when equal shares among the same people give the same cents. */
	function inferMode(): string {
		if (!initial || initial.shares.length === 0) return 'none';
		const total = initial.shares.reduce((n, s) => n + s.amount, 0);
		const equal = computeShares(
			total,
			'equal',
			initial.shares.map((s) => ({ userId: s.userId, value: 0 }))
		);
		const same = equal?.every(
			(e) => initial.shares.find((s) => s.userId === e.userId)?.amount === e.amount
		);
		return same ? 'equal' : 'amounts';
	}

	// svelte-ignore state_referenced_locally
	let mode = $state<string>(initial ? inferMode() : 'equal');
	// svelte-ignore state_referenced_locally
	let paidBy = $state(initial?.paidBy ?? me);
	// svelte-ignore state_referenced_locally
	let chosen = $state<string[]>(initial?.shares.map((s) => s.userId) ?? members.map((m) => m.id));
	// svelte-ignore state_referenced_locally
	let values = $state<Record<string, string>>(
		Object.fromEntries((initial?.shares ?? []).map((s) => [s.userId, formatInput(s.amount)]))
	);

	const percentText = (v: number) => String(v / 100).replace('.', ',');
	/** Starts a per-person mode from an equal split, which the user then adjusts. */
	function prefill(next: string) {
		if (next !== 'percent' && next !== 'amounts') return;
		const base = computeShares(next === 'percent' ? 10000 : cents, 'equal', everyone()) ?? [];
		values = Object.fromEntries(
			base.map((s) => [
				s.userId,
				next === 'percent' ? percentText(s.amount) : formatInput(s.amount)
			])
		);
	}
	// svelte-ignore state_referenced_locally
	let previous = mode;
	$effect(() => {
		if (mode === previous) return;
		previous = mode;
		prefill(mode);
	});

	const target = $derived(mode === 'percent' ? 10000 : cents);
	const entered = $derived(
		members.reduce((n, m) => {
			const v = values[m.id] ?? '';
			return n + ((mode === 'percent' ? parsePercent(v) : parseCents(v)) ?? 0);
		}, 0)
	);
	const rest = $derived(target - entered);

	const options = [
		{ value: 'equal', label: 'À parts égales' },
		{ value: 'percent', label: 'En pourcentages' },
		{ value: 'amounts', label: 'En montants' },
		{ value: 'none', label: 'Pas partagée' }
	];
</script>

<fieldset>
	<legend>Partage</legend>
	<Select label="Répartition" name="splitMode" bind:value={mode} {options} />
	{#if mode !== 'none'}
		<Select
			label="Payé par"
			name="paidBy"
			bind:value={paidBy}
			options={members.map((m) => ({ value: m.id, label: m.name }))}
		/>
		{#if mode === 'equal'}
			<div class="people" role="group" aria-label="Partagée entre">
				{#each members as m (m.id)}
					<label class="inline">
						<input type="checkbox" name="with" value={m.id} bind:group={chosen} />
						{m.name}
					</label>
				{/each}
			</div>
		{:else}
			<div class="people">
				{#each members as m (m.id)}
					<label class="row">
						<span>{m.name}</span>
						<input
							name={`value:${m.id}`}
							bind:value={values[m.id]}
							inputmode="decimal"
							autocomplete="off"
							aria-label={`Part de ${m.name} (${mode === 'percent' ? '%' : '€'})`}
						/>
						<span class="unit">{mode === 'percent' ? '%' : '€'}</span>
					</label>
				{/each}
			</div>
			{#if rest !== 0}
				<p class="muted" role="status">
					{#if mode === 'percent'}
						{rest > 0 ? 'Reste' : 'En trop'} {percentText(Math.abs(rest))} %
					{:else}
						{rest > 0 ? 'Reste' : 'En trop'} <Amount value={Math.abs(rest)} size="s" />
					{/if}
				</p>
			{/if}
		{/if}
	{/if}
</fieldset>

<style>
	fieldset {
		border: 1.5px solid var(--line);
		border-radius: var(--r-m);
		padding: var(--sp-3) var(--sp-4);
		display: grid;
		gap: var(--sp-3);
	}
	legend {
		font-size: var(--fs-label);
		font-weight: var(--fw-semi);
		color: var(--text-2);
		padding: 0 6px;
	}
	.people {
		display: grid;
		gap: var(--sp-2);
	}
	.row {
		display: grid;
		grid-template-columns: 1fr 6.5rem auto;
		align-items: center;
		gap: var(--sp-2);
	}
	.row input {
		min-height: 44px;
		padding: 0 12px;
		border-radius: var(--r-m);
		border: 1.5px solid var(--line-strong);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		text-align: right;
	}
	.unit {
		color: var(--text-2);
	}
</style>
