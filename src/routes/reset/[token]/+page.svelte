<script lang="ts">
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Nouveau mot de passe · Koin</title></svelte:head>

<main>
	<h1>Nouveau mot de passe</h1>
	{#if data.valid}
		<p>Bonjour {data.name}. Toutes vos sessions ouvertes seront fermées.</p>
		<form method="POST">
			<label>
				Mot de passe (12 caractères minimum)
				<input
					name="password"
					type="password"
					autocomplete="new-password"
					minlength="12"
					required
				/>
			</label>
			<label>
				Confirmation
				<input name="confirm" type="password" autocomplete="new-password" minlength="12" required />
			</label>
			{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
			<button type="submit">Enregistrer</button>
		</form>
	{:else}
		<p class="error">
			Ce lien est invalide ou a expiré. Demandez-en un nouveau à l’administrateur.
		</p>
	{/if}
</main>
