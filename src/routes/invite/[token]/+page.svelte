<script lang="ts">
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Invitation · Koin</title></svelte:head>

<main>
	<h1>Bienvenue sur Koin</h1>
	{#if data.valid}
		<p>
			Bonjour {data.name}. Choisissez un mot de passe pour le compte <strong>{data.email}</strong>.
		</p>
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
			<button type="submit">Créer mon compte</button>
		</form>
	{:else}
		<p class="error">Ce lien d’invitation est invalide ou a expiré. Demandez-en un nouveau.</p>
	{/if}
</main>
