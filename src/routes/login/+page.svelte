<script lang="ts">
	import type { PageProps } from './$types';
	import { onMount } from 'svelte';
	import { passkeysSupported, signInWithPasskey } from '#lib/passkey-client.js';
	let { form }: PageProps = $props();
	let supported = $state(false);
	let busy = $state(false);
	let passkeyError = $state('');
	onMount(() => (supported = passkeysSupported()));

	async function usePasskey() {
		busy = true;
		passkeyError = '';
		const error = await signInWithPasskey();
		if (error) {
			passkeyError = error;
			busy = false;
		} else {
			// Full reload: the layout data (user, theme) must be read again.
			location.assign('/');
		}
	}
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
	{#if supported}
		<div class="passkey">
			<p class="muted">ou</p>
			<button type="button" class="secondary" onclick={usePasskey} disabled={busy}>
				Connexion avec une passkey
			</button>
			{#if passkeyError}<p class="error" role="alert">{passkeyError}</p>{/if}
		</div>
	{/if}
	<p class="muted">Pas de compte ? L’accès se fait sur invitation.</p>
</main>
