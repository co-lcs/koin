<script lang="ts">
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
</script>

<svelte:head><title>Enveloppes · Koin</title></svelte:head>

<main>
	<h1>Enveloppes</h1>
	<p class="placeholder">Le budget par enveloppes arrive dans un prochain incrément.</p>
	<p class="placeholder">Chaque catégorie de dépense principale deviendra une enveloppe.</p>
	<Button href={resolve('/categories')} variant="secondary">Gérer les catégories</Button>
</main>
