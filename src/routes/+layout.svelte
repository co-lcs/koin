<script lang="ts">
	import './layout.css';
	import { resolve } from '$app/paths';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if data.user}
	<header class="top">
		<a href={resolve('/')}><strong>Koin</strong></a>
		<nav>
			{#if data.user.role === 'admin'}<a href={resolve('/admin/users')}>Utilisateurs</a>{/if}
			<a href={resolve('/account')}>Compte</a>
			<form method="POST" action="/logout" style="margin:0">
				<button class="secondary" type="submit">Déconnexion</button>
			</form>
		</nav>
	</header>
{/if}

{@render children()}
