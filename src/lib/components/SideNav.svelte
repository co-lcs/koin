<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ADD_HREF, NAV_ITEMS, isActive } from '#lib/nav.js';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';
	import SyncStatus from './SyncStatus.svelte';

	let { displayName, isAdmin }: { displayName: string; isAdmin: boolean } = $props();
</script>

<aside class="side">
	<a class="wordmark" href={resolve('/')}>Koin</a>
	<Button href={resolve(ADD_HREF)} size="sm"><Icon name="g-plus" size={18} />Ajouter</Button>
	<nav aria-label="Navigation principale">
		{#each NAV_ITEMS as item (item.href)}
			<a
				href={resolve(item.href)}
				aria-current={isActive(item.href, page.url.pathname) ? 'page' : undefined}
			>
				{item.label}
			</a>
		{/each}
	</nav>
	<div class="foot">
		<SyncStatus />
		<span>{displayName}</span>
		<a
			href={resolve('/account')}
			aria-current={page.url.pathname === '/account' ? 'page' : undefined}
		>
			Mon compte
		</a>
		{#if isAdmin}<a href={resolve('/admin/users')}>Utilisateurs</a>{/if}
	</div>
</aside>

<style>
	.side {
		position: sticky;
		top: 0;
		height: 100dvh;
		width: var(--side-w);
		flex: none;
		border-right: 1px solid var(--line);
		padding: 22px 14px;
		display: none;
		flex-direction: column;
		gap: 2px;
		background: var(--bg);
	}
	@media (min-width: 900px) {
		.side {
			display: flex;
		}
	}
	.wordmark {
		padding: 0 10px 18px;
		font: var(--fw-semi) 1.4rem var(--font-num);
		font-variation-settings: var(--num-settings);
		color: var(--text);
		text-decoration: none;
	}
	nav {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin-top: 14px;
	}
	nav a,
	.foot a {
		display: flex;
		align-items: center;
		min-height: 38px;
		padding: 0 10px;
		border-radius: var(--r-s);
		color: var(--text-2);
		font-weight: var(--fw-medium);
		font-size: 15px;
		text-decoration: none;
		position: relative;
	}
	nav a:hover,
	.foot a:hover {
		background: var(--surface);
	}
	a[aria-current='page'] {
		color: var(--text);
		background: var(--surface-2);
		font-weight: 620;
	}
	nav a[aria-current='page']::before {
		content: '';
		position: absolute;
		left: -14px;
		top: 9px;
		bottom: 9px;
		width: 3px;
		border-radius: 0 3px 3px 0;
		background: var(--accent);
	}
	.foot {
		margin-top: auto;
		padding-top: 12px;
		border-top: 1px solid var(--line);
		font-size: 13px;
		color: var(--text-2);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.foot :global(.sync) {
		align-self: flex-start;
		margin-bottom: 6px;
	}
	.foot span:not(.sync) {
		padding: 0 10px;
	}
</style>
