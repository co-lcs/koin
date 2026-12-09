<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Sécuriser le compte · Koin</title></svelte:head>

<main>
	{#if form?.codes}
		<h1>Codes de secours</h1>
		<p>
			Conservez ces codes dans un endroit sûr. Chacun ne sert qu’une fois et remplace l’application
			d’authentification si vous perdez votre téléphone. <strong>
				Ils ne seront plus affichés.
			</strong>
		</p>
		<ul class="codes mono">
			{#each form.codes as code (code)}<li>{code}</li>{/each}
		</ul>
		<a href={resolve('/')} data-sveltekit-reload>J’ai noté mes codes, continuer</a>
	{:else if data.enrolled}
		<h1>Vérification en deux étapes</h1>
		<p>Elle est déjà configurée. <a href={resolve('/')}>Retour à l’accueil</a></p>
	{:else}
		<h1>Sécuriser votre compte</h1>
		<p>
			Scannez ce code avec une application d’authentification (Apple Mots de passe, Aegis, Ente
			Auth, Google Authenticator…), puis saisissez le code à 6 chiffres affiché.
		</p>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- SVG generated server-side from our own data -->
		<div class="qr" role="img" aria-label="QR code d’enrôlement">{@html data.qr}</div>
		<p class="muted">Pas de caméra ? Saisissez la clé : <code>{data.secret}</code></p>
		<form method="POST">
			<label>
				Code à 6 chiffres
				<input
					name="code"
					inputmode="numeric"
					autocomplete="one-time-code"
					maxlength="7"
					required
				/>
			</label>
			{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
			<button type="submit">Activer</button>
		</form>
	{/if}
</main>
