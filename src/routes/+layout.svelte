<script lang="ts">
	import '#lib/styles/fonts.css';
	import '#lib/styles/tokens.css';
	import '#lib/styles/charts.css';
	import './layout.css';
	import { resolve } from '$app/paths';
	import favicon from '#lib/assets/favicon.svg';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import SideNav from '#lib/components/SideNav.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	// Without a configured second factor every page redirects to /setup-2fa: no navigation there.
	const showNav = $derived(!!data.user && (data.user.totpEnabled || data.user.totpExempt));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="shell">
	{#if showNav && data.user}
		<SideNav displayName={data.user.displayName} isAdmin={data.user.role === 'admin'} />
	{/if}
	<div class="content">
		{#if showNav && data.user}
			<header class="top">
				<a class="wordmark" href={resolve('/')}>Koin</a>
				<nav aria-label="Compte">
					{#if data.user.role === 'admin'}<a href={resolve('/admin/users')}>Utilisateurs</a>{/if}
					<a href={resolve('/account')}>Mon compte</a>
				</nav>
			</header>
		{/if}
		{@render children()}
	</div>
</div>

{#if showNav}<BottomNav />{/if}
