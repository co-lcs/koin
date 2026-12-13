<script lang="ts">
	import { compareBar } from '#lib/charts.js';
	import { formatAmount } from '#lib/format.js';

	type Row = {
		id: string;
		name: string;
		kind: 'expense' | 'savings';
		planned: number;
		spent: number;
	};
	let { rows, closed }: { rows: Row[]; closed: boolean } = $props();

	const max = $derived(Math.max(1, ...rows.map((r) => Math.max(r.planned, r.spent))));
	const plannedTotal = $derived(rows.reduce((n, r) => n + r.planned, 0));
	const spentTotal = $derived(rows.reduce((n, r) => n + r.spent, 0));
	const verdict = (r: Row) => {
		const diff = r.planned - r.spent;
		if (r.kind === 'savings')
			return diff > 0 ? `${formatAmount(diff)} à mettre de côté` : 'Objectif atteint';
		if (r.planned === 0) return 'Rien de prévu';
		return diff >= 0
			? `${formatAmount(diff)} ${closed ? 'non dépensés' : 'restants'}`
			: `${formatAmount(-diff)} de trop`;
	};
</script>

<ul>
	{#each rows as r (r.id)}
		{@const bar = compareBar(r.planned, r.spent, max, r.kind === 'expense')}
		<li>
			<div class="head">
				<span class="name">{r.name}</span>
				<span class="nums">
					{formatAmount(r.spent)} <span class="muted">sur {formatAmount(r.planned)}</span>
				</span>
			</div>
			<div
				class="track"
				role="img"
				aria-label="{r.name} : {formatAmount(r.spent)} sur {formatAmount(r.planned)} prévus"
			>
				{#if r.planned > 0}<i class="plan" style:width="{bar.planned}%"></i>{/if}
				<i class="within" style:width="{bar.within}%"></i>
				{#if bar.over > 0}<i class="over" style:left="{bar.within}%" style:width="{bar.over}%"
					></i>{/if}
			</div>
			<span
				class="verdict"
				class:bad={r.kind === 'expense' && r.planned > 0 && r.spent > r.planned}
			>
				{verdict(r)}
			</span>
		</li>
	{/each}
</ul>
<p class="total">
	<strong>{formatAmount(spentTotal)}</strong>
	<span class="muted">dépensés ou mis de côté sur {formatAmount(plannedTotal)} prévus</span>
</p>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--sp-3);
	}
	.head {
		display: flex;
		justify-content: space-between;
		gap: var(--sp-3);
		flex-wrap: wrap;
	}
	.name {
		font-weight: var(--fw-semi);
	}
	.track {
		position: relative;
		height: 12px;
		margin-top: 6px;
	}
	.track i {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		border-radius: 3px;
	}
	.plan {
		background: var(--line);
	}
	.within {
		background: var(--accent);
		height: 8px;
		top: 2px !important;
		bottom: auto !important;
	}
	.over {
		background: repeating-linear-gradient(45deg, var(--warn) 0 2px, var(--warn-soft) 2px 5px);
		border: 1px solid var(--warn);
		border-left: 0;
	}
	.verdict {
		font-size: var(--fs-label);
		color: var(--text-2);
	}
	.verdict.bad {
		color: var(--warn);
		font-weight: var(--fw-semi);
	}
	.total {
		margin-top: var(--sp-4);
		display: flex;
		gap: var(--sp-2);
		flex-wrap: wrap;
	}
</style>
