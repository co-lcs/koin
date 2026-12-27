<script lang="ts">
	import AccountForm from '#lib/components/AccountForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Nouveau compte · Koin</title></svelte:head>

<main>
	<h1>Nouveau compte</h1>
	<AccountForm
		action="?/create"
		submitLabel="Créer le compte"
		users={data.users}
		self={data.user!}
		error={form?.error}
	/>
</main>
