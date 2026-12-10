<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { CATEGORY_KIND_OPTIONS } from '#lib/categories.js';
	import Button from '#lib/components/Button.svelte';
	import CategoryForm from '#lib/components/CategoryForm.svelte';
	import Field from '#lib/components/Field.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const c = $derived(data.category);
</script>

<svelte:head><title>{c.label} · Koin</title></svelte:head>

<main>
	<p><a href={resolve('/categories')}>← Catégories</a></p>
	<h1>{c.label}</h1>
	<p class="muted">
		{CATEGORY_KIND_OPTIONS.find((k) => k.value === c.kind)?.label}{c.archived ? ' · archivée' : ''}
	</p>

	{#if c.isOwner}
		{#key c.id}
			<CategoryForm
				action="?/update"
				submitLabel="Enregistrer"
				users={data.users}
				values={{ name: c.name, memberIds: c.memberIds }}
				error={form?.error}
			/>
		{/key}
	{:else}
		<p class="muted">Seul le propriétaire peut modifier cette catégorie.</p>
	{/if}

	{#if !c.parentId}
		<h2>Sous-catégories</h2>
		{#if data.children.length === 0}
			<p class="muted">Aucune sous-catégorie.</p>
		{:else}
			<ul>
				{#each data.children as child (child.id)}
					<li><a href={resolve('/categories/[id]', { id: child.id })}>{child.name}</a></li>
				{/each}
			</ul>
		{/if}
		{#if c.isOwner && !c.archived}
			<form method="POST" action="?/add" use:enhance>
				<Field
					label="Nouvelle sous-catégorie"
					name="name"
					maxlength={40}
					error={form?.addError}
					required
				/>
				<Button type="submit" variant="secondary" block>Ajouter la sous-catégorie</Button>
			</form>
		{/if}
	{/if}

	{#if c.isOwner}
		<form method="POST" action="?/archive">
			<input type="hidden" name="archived" value={c.archived ? '0' : '1'} />
			<Button type="submit" variant="ghost" block>
				{c.archived ? 'Désarchiver' : 'Archiver la catégorie'}
			</Button>
		</form>
		{#if !c.archived}
			<p class="muted">
				Une catégorie archivée n’est plus proposée à la saisie ; les opérations la conservent.
			</p>
		{/if}
	{/if}
</main>
