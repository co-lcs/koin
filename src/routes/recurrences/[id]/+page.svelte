<script lang="ts">
	import { resolve } from '$app/paths';
	import Amount from '#lib/components/Amount.svelte';
	import Button from '#lib/components/Button.svelte';
	import { frequencyLabel } from '#lib/recurrence.js';
	import EditForm from './EditForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Récurrence · Koin</title></svelte:head>

<main>
	<p><a href={resolve('/recurrences')}>← Récurrences</a></p>
	<h1>Récurrence</h1>
	{#if data.readOnly}
		<Amount value={data.readOnly.amount} size="xl" />
		<p>De {data.readOnly.from} vers {data.readOnly.to}</p>
		<p class="muted">{frequencyLabel(data.readOnly.unit, data.readOnly.every)}</p>
		<p class="muted">{data.readOnly.reason}</p>
	{:else}
		{#if data.suspended}
			<p class="notice">Suspendue : un de ses comptes est archivé.</p>
		{/if}
		<EditForm {data} {form} />
	{/if}
	{#if !data.readOnly || data.readOnly.suspended}
		{#if data.readOnly && form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<form method="POST" action="?/delete">
			<Button type="submit" variant="ghost" block>Arrêter la récurrence</Button>
		</form>
		<p class="muted">Les opérations déjà créées sont conservées.</p>
	{/if}
</main>
