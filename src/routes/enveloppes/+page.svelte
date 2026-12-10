<script lang="ts">
	import { resolve } from '$app/paths';
	import { METHOD_LABELS, ALLOCATION_METHODS, monthLabel, shiftMonth } from '#lib/budget.js';
	import { proposal, type AllocationMethod } from '#lib/budget.js';
	import { parseCents } from '#lib/accounts.js';
	import Amount from '#lib/components/Amount.svelte';
	import Button from '#lib/components/Button.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import EnvelopeRow from '#lib/components/EnvelopeRow.svelte';
	import Field from '#lib/components/Field.svelte';
	import Sheet from '#lib/components/Sheet.svelte';
	import { formatAmount, formatInput } from '#lib/format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const left = $derived(data.income - data.allocated);
	// How a closed month ended, for expenses: savings are not spending.
	const gap = $derived(
		data.envelopes
			.filter((e) => e.kind === 'expense')
			.reduce((sum, e) => sum + e.spent - e.allocated, 0)
	);
	const share = $derived(
		data.income > 0 ? Math.min(100, Math.round((data.allocated / data.income) * 100)) : 0
	);
	const groups = $derived(
		[
			{ title: 'Dépenses', items: data.envelopes.filter((e) => e.kind === 'expense') },
			{ title: 'Épargne', items: data.envelopes.filter((e) => e.kind === 'savings') }
		].filter((g) => g.items.length > 0)
	);
	const total = (items: { allocated: number }[]) => items.reduce((sum, e) => sum + e.allocated, 0);
	const link = (month: string, budget: string) =>
		`${resolve('/enveloppes')}?mois=${month}&budget=${encodeURIComponent(budget)}`;

	// One sheet at a time: an envelope, the expected income, or the distribution of what is left.
	let editing = $state<string | null>(null);
	let sheet = $state<'envelope' | 'income' | 'distribute' | null>(null);
	let amount = $state('');
	let method = $state<AllocationMethod>('overspent');

	const current = $derived(data.envelopes.find((e) => e.id === editing));
	const typed = $derived(Math.max(0, parseCents(amount) ?? 0));
	const leftAfter = $derived(left + (current?.allocated ?? 0) - typed);
	const preview = $derived(proposal(method, data.envelopes, left));
	const leftAfterPreview = $derived(left - preview.reduce((sum, p) => sum + p.add, 0));

	function open(kind: 'envelope' | 'income', value: number, id: string | null = null) {
		editing = id;
		amount = formatInput(value);
		sheet = kind;
	}
	const set = (cents: number) => (amount = formatInput(Math.max(0, cents)));
</script>

<svelte:head><title>Enveloppes · Koin</title></svelte:head>

{#snippet hidden()}
	<input type="hidden" name="month" value={data.month} />
	<input type="hidden" name="budget" value={data.key} />
{/snippet}

<main>
	<h1 class="sr">Enveloppes</h1>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- built from resolve() by `link` -->
	<nav class="month" aria-label="Mois">
		<a href={link(shiftMonth(data.month, -1), data.key)} aria-label="Mois précédent">‹</a>
		<h2>{monthLabel(data.month)}</h2>
		<a href={link(shiftMonth(data.month, 1), data.key)} aria-label="Mois suivant">›</a>
	</nav>
	{#if data.budgets.length > 1}
		<nav class="budgets" aria-label="Budget">
			{#each data.budgets as b (b.key)}
				<a href={link(data.month, b.key)} aria-current={b.key === data.key ? 'page' : undefined}>
					{b.label}
				</a>
			{/each}
		</nav>
	{/if}
	<!-- eslint-enable svelte/no-navigation-without-resolve -->

	<p class="label">Reste à répartir</p>
	<Amount value={left} size="hero" />
	{#if left < 0}<p class="over">Dépasse les revenus de {formatAmount(-left)}</p>{/if}
	<div class="alloc" class:too-much={left < 0} aria-hidden="true">
		<i style:width="{left < 0 ? 100 : share}%"></i>
	</div>
	<dl>
		<div>
			<dt>Revenus prévus</dt>
			<dd>
				{formatAmount(data.income)}
				{#if data.editable}
					<Button
						variant="ghost"
						size="sm"
						aria-label="Modifier les revenus"
						onclick={() => open('income', data.income)}
					>
						Modifier
					</Button>
				{/if}
			</dd>
		</div>
		<div>
			<dt>Réparti</dt>
			<dd>{formatAmount(data.allocated)}</dd>
		</div>
	</dl>
	{#if data.editable && left > 0 && data.envelopes.length > 0}
		<Button variant="secondary" size="sm" onclick={() => (sheet = 'distribute')}>
			Répartir le reste
		</Button>
	{/if}
	{#if !data.editable && data.envelopes.length > 0}
		<p class="muted">
			{gap > 0
				? `Dépensé ${formatAmount(gap)} de plus que prévu.`
				: `Dépensé ${formatAmount(-gap)} de moins que prévu.`}
		</p>
	{/if}
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}

	{#if data.envelopes.length === 0}
		<EmptyState title="Aucune enveloppe">
			<p class="muted">
				Chaque catégorie principale de dépense ou d’épargne est une enveloppe. Les catégories
				partagées forment le budget commun.
			</p>
		</EmptyState>
	{/if}
	{#each groups as g (g.title)}
		<div class="group">
			<h3>{g.title}</h3>
			<span>{formatAmount(total(g.items))} alloués</span>
		</div>
		<ul>
			{#each g.items as e (e.id)}
				<li>
					{#if data.editable}
						<button
							type="button"
							class="envelope"
							onclick={() => open('envelope', e.allocated, e.id)}
						>
							<EnvelopeRow name={e.name} kind={e.kind} allocated={e.allocated} spent={e.spent} />
						</button>
					{:else}
						<EnvelopeRow name={e.name} kind={e.kind} allocated={e.allocated} spent={e.spent} />
					{/if}
				</li>
			{/each}
		</ul>
	{/each}

	<p class="manage">
		<Button href={resolve('/categories')} variant="ghost" block>Gérer les catégories</Button>
	</p>
</main>

<Sheet
	bind:open={() => sheet === 'envelope', (v) => !v && (sheet = null)}
	title={current?.name ?? ''}
>
	<form method="POST" action="?/allocate">
		{@render hidden()}
		<input type="hidden" name="categoryId" value={editing} />
		<Field
			label="Alloué (€)"
			name="amount"
			bind:value={amount}
			inputmode="decimal"
			autocomplete="off"
			required
		/>
		<div class="steps">
			{#each [-5000, -1000, 1000, 5000] as step (step)}
				<Button variant="secondary" size="sm" onclick={() => set(typed + step)}>
					{step > 0 ? '+' : '−'}{Math.abs(step) / 100} €
				</Button>
			{/each}
			<Button variant="secondary" size="sm" onclick={() => set(typed + leftAfter)}>
				Ajouter le reste
			</Button>
		</div>
		<p>Dépensé ce mois : {formatAmount(current?.spent ?? 0)}</p>
		<p class:over={leftAfter < 0} aria-live="polite">
			{leftAfter < 0
				? `Dépasse les revenus de ${formatAmount(-leftAfter)}`
				: `Reste à répartir après : ${formatAmount(leftAfter)}`}
		</p>
		<Button type="submit" block>Enregistrer</Button>
	</form>
	{#if editing}
		<p>
			<a href={resolve('/categories/[id]', { id: editing })}>Renommer, partager ou archiver</a>
		</p>
	{/if}
</Sheet>

<Sheet bind:open={() => sheet === 'income', (v) => !v && (sheet = null)} title="Revenus prévus">
	<form method="POST" action="?/income">
		{@render hidden()}
		<Field
			label="Montant par mois (€)"
			name="amount"
			bind:value={amount}
			inputmode="decimal"
			autocomplete="off"
			hint="Reconduit les mois suivants, jusqu’à ce que tu le changes."
			required
		/>
		<Button type="submit" block>Enregistrer</Button>
	</form>
</Sheet>

<Sheet
	bind:open={() => sheet === 'distribute', (v) => !v && (sheet = null)}
	title="Répartir {formatAmount(left)}"
>
	<form method="POST" action="?/distribute">
		{@render hidden()}
		<fieldset>
			<legend>Méthode</legend>
			{#each ALLOCATION_METHODS as m (m)}
				<label class="inline">
					<input type="radio" name="method" value={m} bind:group={method} />
					{METHOD_LABELS[m]}
				</label>
			{/each}
		</fieldset>
		{#if preview.length === 0}
			<p class="muted">Rien à répartir avec cette méthode.</p>
		{:else}
			<ul>
				{#each preview as p (p.id)}
					{@const e = data.envelopes.find((x) => x.id === p.id)!}
					<li class="change">
						<span>{e.name}</span>
						<span>{formatAmount(e.allocated)} → {formatAmount(e.allocated + p.add)}</span>
					</li>
				{/each}
			</ul>
		{/if}
		<p>Reste à répartir après : {formatAmount(leftAfterPreview)}</p>
		<Button type="submit" block disabled={preview.length === 0}>Appliquer</Button>
	</form>
</Sheet>

<style>
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.month {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.month h2 {
		margin: 0;
		font-size: var(--fs-title);
	}
	.month a {
		width: var(--hit);
		height: var(--hit);
		display: grid;
		place-items: center;
		font-size: 1.6rem;
		text-decoration: none;
		color: var(--text);
	}
	.budgets {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
		margin: var(--sp-3) 0;
	}
	.budgets a {
		min-height: var(--hit);
		display: inline-flex;
		align-items: center;
		padding: 0 16px;
		border-radius: var(--r-pill);
		border: 1.5px solid var(--line);
		color: var(--text-2);
		text-decoration: none;
		font-weight: var(--fw-medium);
	}
	.budgets a[aria-current='page'] {
		background: var(--surface-2);
		border-color: var(--line-strong);
		color: var(--text);
	}
	.label {
		margin: var(--sp-4) 0 4px;
		color: var(--text-2);
		font-size: var(--fs-label);
		font-weight: var(--fw-semi);
	}
	.over {
		color: var(--warn);
		font-weight: var(--fw-semi);
	}
	.alloc {
		height: 10px;
		border-radius: var(--r-pill);
		background: var(--surface-2);
		overflow: hidden;
		margin: 16px 0 8px;
	}
	.alloc i {
		display: block;
		height: 100%;
		background: var(--accent);
	}
	.too-much i {
		background: var(--warn);
	}
	dl {
		margin: 0 0 var(--sp-3);
	}
	dl div,
	.change {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--sp-3);
		min-height: var(--hit);
	}
	dt {
		color: var(--text-2);
	}
	dd {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		margin: 0;
	}
	.group {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		margin-top: var(--sp-5);
		padding-bottom: 6px;
		border-bottom: 1.5px solid var(--text);
		font-size: var(--fs-label);
		color: var(--text-2);
	}
	.group h3 {
		margin: 0;
		font-size: 1.05rem;
		color: var(--text);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		border-bottom: 1px solid var(--line);
	}
	.envelope {
		display: block;
		width: 100%;
		text-align: left;
		padding: 0;
		border: 0;
		border-radius: var(--r-s);
		background: transparent;
		color: var(--text);
		font-weight: normal;
		cursor: pointer;
	}
	.steps {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
	}
	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
		display: grid;
		gap: var(--sp-2);
	}
	label.inline {
		display: flex;
		align-items: center;
		min-height: var(--hit);
		color: var(--text);
	}
	input[type='radio'] {
		accent-color: var(--accent);
	}
	.manage {
		margin-top: var(--sp-5);
	}
</style>
