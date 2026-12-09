<script lang="ts">
	import { accountIcon, accountTypeLabel } from '#lib/accounts.js';
	import Amount from './Amount.svelte';
	import Icon from './Icon.svelte';

	type Props = {
		name: string;
		type: string;
		balance: number;
		shared: boolean;
		selected?: boolean;
		href: string;
	};
	let { name, type, balance, shared, selected = false, href }: Props = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass a resolved path -->
<a class="acard" {href} aria-current={selected ? 'true' : undefined} data-sveltekit-noscroll>
	<span class="top">
		<span class="pic"><Icon name={accountIcon(type, shared)} size={23} /></span>
		{#if shared}<span class="tag">Commun</span>{/if}
	</span>
	<span class="name">{name}</span>
	<span class="type">{accountTypeLabel(type)}</span>
	<Amount value={balance} size="l" />
</a>

<style>
	.acard {
		flex: none;
		width: 272px;
		scroll-snap-align: start;
		background: var(--surface);
		border-radius: var(--r-l);
		padding: 16px 18px 18px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		text-align: left;
		color: var(--text);
		text-decoration: none;
	}
	.acard[aria-current='true'] {
		box-shadow: inset 0 0 0 1.5px var(--accent);
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 10px;
	}
	.pic {
		width: 42px;
		height: 42px;
		border-radius: 14px;
		display: grid;
		place-items: center;
		color: var(--s1);
		background: color-mix(in srgb, var(--s1) 17%, transparent);
	}
	.tag {
		font-size: var(--fs-caption);
		font-weight: var(--fw-semi);
		padding: 1px 8px;
		border: 1px solid var(--line-strong);
		border-radius: 6px;
		color: var(--text-2);
	}
	.name {
		font-weight: var(--fw-semi);
		font-size: var(--fs-row);
	}
	.type {
		font-size: var(--fs-label);
		color: var(--text-2);
		margin-bottom: 10px;
	}
</style>
