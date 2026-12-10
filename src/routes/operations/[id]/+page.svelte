<script lang="ts">
	import { resolve } from '$app/paths';
	import Amount from '#lib/components/Amount.svelte';
	import EditForm from './EditForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const dateFmt = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });
</script>

<svelte:head><title>Opération · Koin</title></svelte:head>

<main>
	<p><a href={resolve('/')}>← Accueil</a></p>
	{#if data.readOnly}
		<h1>Virement</h1>
		<Amount value={data.readOnly.amount} size="xl" />
		<p>De {data.readOnly.from} vers {data.readOnly.to}</p>
		<p class="muted">
			{dateFmt.format(new Date(`${data.readOnly.occurredOn}T12:00:00`))}
			{#if data.readOnly.note}· {data.readOnly.note}{/if}
		</p>
		<p class="muted">{data.readOnly.reason}</p>
	{:else}
		<h1>Modifier l’opération</h1>
		<EditForm {data} {form} />
	{/if}
</main>
