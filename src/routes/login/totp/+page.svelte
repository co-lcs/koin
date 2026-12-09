<script lang="ts">
	import type { PageProps } from './$types';
	let { form }: PageProps = $props();
</script>

<svelte:head><title>Second facteur · Koin</title></svelte:head>

<main>
	<h1>Vérification en deux étapes</h1>
	<p>
		Saisissez le code à 6 chiffres de votre application d’authentification, ou un code de secours.
	</p>
	<form method="POST">
		<label>
			Code
			<input name="code" autocomplete="one-time-code" inputmode="text" required />
		</label>
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<button type="submit">Valider</button>
	</form>
	<form method="POST" action="/logout">
		<button class="secondary" type="submit">Annuler</button>
	</form>
</main>
