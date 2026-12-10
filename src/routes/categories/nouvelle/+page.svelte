<script lang="ts">
	import { resolve } from '$app/paths';
	import CategoryForm from '#lib/components/CategoryForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Nouvelle catégorie · Koin</title></svelte:head>

<main>
	<p><a href={resolve('/categories')}>← Catégories</a></p>
	<h1>Nouvelle catégorie</h1>
	<CategoryForm
		action="?/create"
		submitLabel="Créer la catégorie"
		users={data.users}
		error={form?.error}
	/>
</main>
