<script lang="ts">
	import { envelopeState } from '#lib/budget.js';
	import { formatAmount } from '#lib/format.js';

	type Props = { name: string; kind: 'expense' | 'savings'; allocated: number; spent: number };
	let { name, kind, allocated, spent }: Props = $props();

	const state = $derived(envelopeState(allocated, spent, kind));
	const left = $derived(allocated - spent);
	const percent = $derived(
		allocated > 0 ? Math.round((spent / allocated) * 100) : spent > 0 ? 100 : 0
	);
</script>

<span class="env">
	<span class="top">
		<span class="name">{name}</span>
		<!-- Overspending is said in words, never by colour alone. -->
		<span class="rest" class:over={state === 'over'}>
			{#if state === 'over'}dépassé de {formatAmount(-left)}
			{:else if kind === 'savings' && left < 0}{formatAmount(-left)} de plus que prévu
			{:else if state === 'done'}{kind === 'savings' ? 'versé' : 'soldé'}
			{:else if kind === 'savings'}à verser {formatAmount(left)}
			{:else}reste {formatAmount(left)}{/if}
		</span>
	</span>
	<span class="bar {state}" aria-hidden="true">
		<i style:width="{Math.min(100, percent)}%"></i>
	</span>
	<span class="sub">
		<span>
			{formatAmount(spent)}
			{kind === 'savings' ? 'versés' : ''} sur {formatAmount(allocated)}
		</span>
		<span>{percent} %</span>
	</span>
</span>

<style>
	.env {
		display: block;
		padding: 14px 0 15px;
	}
	.top,
	.sub {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 10px;
	}
	.name {
		font-weight: var(--fw-medium);
		font-size: var(--fs-row);
	}
	.rest {
		font-size: 0.88rem;
		color: var(--text-2);
		white-space: nowrap;
	}
	.rest.over {
		color: var(--warn);
		font-weight: var(--fw-semi);
	}
	.sub {
		font-size: var(--fs-caption);
		color: var(--text-3);
	}
	.bar {
		display: block;
		height: 8px;
		border-radius: var(--r-pill);
		background: var(--surface-2);
		margin: 9px 0 6px;
		overflow: hidden;
	}
	i {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--accent);
	}
	.done i {
		background: var(--text-3);
	}
	.over i {
		background: repeating-linear-gradient(
			135deg,
			var(--warn) 0 4px,
			color-mix(in srgb, var(--warn) 45%, var(--bg)) 4px 8px
		);
	}
</style>
