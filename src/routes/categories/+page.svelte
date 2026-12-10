<script lang="ts">
	import { resolve } from '$app/paths';
	import { CATEGORY_KIND_OPTIONS } from '#lib/categories.js';
	import Button from '#lib/components/Button.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const active = $derived(data.categories.filter((c) => !c.archived));
	const archived = $derived(data.categories.filter((c) => c.archived));
	const groups = $derived(
		CATEGORY_KIND_OPTIONS.map((k) => ({
			title: { expense: 'Dépenses', income: 'Revenus', savings: 'Épargne' }[k.value],
			items: active.filter((c) => c.kind === k.value)
		})).filter((g) => g.items.length > 0)
	);
</script>

<svelte:head><title>Catégories · Koin</title></svelte:head>

{#snippet row(c: (typeof data.categories)[number], text: string)}
	<li class:sub={c.parentId}>
		<a href={resolve('/categories/[id]', { id: c.id })}>
			<span>{text}</span>
			{#if !c.parentId && c.memberIds.length > 1}<span class="tag">Commun</span>{/if}
		</a>
	</li>
{/snippet}

<main>
	<div class="head">
		<h1>Catégories</h1>
		<Button href={resolve('/categories/nouvelle')} size="sm">Nouvelle catégorie</Button>
	</div>

	{#if active.length === 0}
		<EmptyState title="Aucune catégorie">
			<p class="muted">Courses, loyer, salaire… Elles servent à classer les opérations.</p>
		</EmptyState>
	{/if}
	{#each groups as g (g.title)}
		<h2>{g.title}</h2>
		<ul>
			{#each g.items as c (c.id)}{@render row(c, c.name)}{/each}
		</ul>
	{/each}

	{#if archived.length > 0}
		<h2>Archivées</h2>
		<ul>
			{#each archived as c (c.id)}{@render row(c, c.label)}{/each}
		</ul>
	{/if}
</main>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
	}
	h1 {
		margin: 0;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		border-top: 1px solid var(--line);
	}
	a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
		min-height: var(--hit);
		color: var(--text);
		text-decoration: none;
		font-weight: var(--fw-medium);
	}
	.sub a {
		padding-left: var(--sp-5);
		font-weight: normal;
	}
	.tag {
		font-size: var(--fs-caption);
		padding: 1px 8px;
		border: 1px solid var(--line);
		border-radius: 6px;
		color: var(--text-2);
	}
</style>
