<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ADD_HREF, NAV_ITEMS, isActive } from '#lib/nav.js';
	import Icon from './Icon.svelte';

	const left = NAV_ITEMS.slice(0, 2);
	const right = NAV_ITEMS.slice(2);
</script>

<nav class="nav" aria-label="Navigation principale">
	{#each left as item (item.href)}
		<a
			href={resolve(item.href)}
			aria-current={isActive(item.href, page.url.pathname) ? 'page' : undefined}
		>
			<Icon name={item.icon} />{item.label}
		</a>
	{/each}
	<a class="add" href={resolve(ADD_HREF)} aria-label="Ajouter une opération">
		<Icon name="g-plus" size={26} />
	</a>
	{#each right as item (item.href)}
		<a
			href={resolve(item.href)}
			aria-current={isActive(item.href, page.url.pathname) ? 'page' : undefined}
		>
			<Icon name={item.icon} />{item.label}
		</a>
	{/each}
</nav>

<style>
	.nav {
		position: fixed;
		inset: auto 0 0 0;
		z-index: 10;
		display: grid;
		grid-template-columns: 1fr 1fr 84px 1fr 1fr;
		align-items: center;
		height: var(--nav-h);
		padding: 0 6px 12px;
		background: var(--bg);
		border-top: 1px solid var(--line);
	}
	a {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 3px;
		min-height: 56px;
		font-size: 0.72rem;
		font-weight: var(--fw-semi);
		color: var(--text-2);
		text-decoration: none;
		position: relative;
	}
	a[aria-current='page'] {
		color: var(--text);
		font-weight: var(--fw-bold);
	}
	a[aria-current='page']::before {
		content: '';
		position: absolute;
		top: 2px;
		width: 22px;
		height: 3px;
		border-radius: 3px;
		background: var(--accent);
	}
	.add {
		width: 64px;
		min-height: 52px;
		height: 52px;
		margin: 0 auto;
		border-radius: 18px;
		background: var(--accent);
		color: var(--accent-ink);
		box-shadow: var(--shadow-1);
	}
	@media (min-width: 900px) {
		.nav {
			display: none;
		}
	}
</style>
