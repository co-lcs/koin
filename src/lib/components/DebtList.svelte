<script lang="ts">
	import { resolve } from '$app/paths';
	import Amount from './Amount.svelte';
	import Button from './Button.svelte';

	type Props = {
		/** Positive = they owe me, negative = I owe them. */
		debts: { userId: string; displayName: string; amount: number }[];
	};
	let { debts }: Props = $props();
</script>

{#if debts.length > 0}
	<section aria-label="Qui doit quoi">
		<h2>Qui doit quoi</h2>
		<ul>
			{#each debts as d (d.userId)}
				<li>
					<span class="who">
						{#if d.amount > 0}
							{d.displayName} te doit
						{:else}
							Tu dois à {d.displayName}
						{/if}
					</span>
					<Amount value={Math.abs(d.amount)} size="m" tone={d.amount > 0 ? 'pos' : 'warn'} />
					{#if d.amount < 0}
						<Button href="{resolve('/rembourser')}?a={d.userId}" size="sm" variant="ghost">
							Rembourser
						</Button>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	section {
		margin-top: var(--sp-5);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		min-height: 52px;
		border-top: 1px solid var(--line);
	}
	.who {
		flex: 1;
		min-width: 0;
	}
</style>
