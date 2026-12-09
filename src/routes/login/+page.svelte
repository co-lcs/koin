<script lang="ts">
	import type { PageProps } from './$types';
	let { form }: PageProps = $props();
</script>

<svelte:head><title>Connexion · Koin</title></svelte:head>

<main>
	<h1>Koin</h1>
	<form method="POST">
		<label>
			Adresse email
			<input name="email" type="email" autocomplete="username" required value={form?.email ?? ''} />
		</label>
		<label>
			Mot de passe
			<input name="password" type="password" autocomplete="current-password" required />
		</label>
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<button type="submit">Se connecter</button>
	</form>
	<p class="muted">Pas de compte ? L’accès se fait sur invitation.</p>
</main>
