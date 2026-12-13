<script lang="ts">
	import type { PageProps } from './$types';
	import Button from '#lib/components/Button.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import { THEME_OPTIONS } from '#lib/theme.js';
	let { data, form }: PageProps = $props();
	let theme = $derived(data.theme ?? '');
	// Live preview, and keeps <html> right after a save (the server rendered it with the old value).
	$effect(() => {
		if (theme) document.documentElement.dataset.theme = theme;
		else delete document.documentElement.dataset.theme;
	});
	const fmt = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<svelte:head><title>Compte · Koin</title></svelte:head>

<main>
	<h1>Mon compte</h1>

	<h2>Apparence</h2>
	<form method="POST" action="?/theme">
		<Segmented label="Thème" name="theme" options={THEME_OPTIONS} bind:value={theme} />
		{#if form?.section === 'theme' && form.done}<p class="notice" role="status">{form.done}</p>{/if}
		{#if form?.section === 'theme' && form.error}<p class="error" role="alert">{form.error}</p>{/if}
		<div><Button type="submit" size="sm">Enregistrer</Button></div>
	</form>

	<h2>Mot de passe</h2>
	<form method="POST" action="?/password">
		<label>
			Mot de passe actuel<input
				name="current"
				type="password"
				autocomplete="current-password"
				required
			/>
		</label>
		<label>
			Nouveau mot de passe<input
				name="next"
				type="password"
				autocomplete="new-password"
				minlength="12"
				required
			/>
		</label>
		<label>
			Confirmation<input
				name="confirm"
				type="password"
				autocomplete="new-password"
				minlength="12"
				required
			/>
		</label>
		{#if form?.section === 'password'}
			{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
			{#if form.done}<p class="notice">{form.done}</p>{/if}
		{/if}
		<button type="submit">Modifier</button>
	</form>

	<h2>Exporter mes opérations</h2>
	<form method="GET" action="/export/operations.csv" data-sveltekit-reload>
		<label>Du<input name="du" type="date" /></label>
		<label>Au<input name="au" type="date" /></label>
		<p class="muted">
			Fichier CSV (tableur), tous les comptes auxquels tu as accès, comptes archivés compris. Sans
			dates, tout l’historique.
		</p>
		<div><Button type="submit" size="sm">Télécharger</Button></div>
	</form>

	<h2>Sessions</h2>
	<table>
		<tbody>
			{#each data.sessions as s (s.lastSeenAt + s.userAgent)}
				<tr>
					<td>{s.userAgent.slice(0, 60)}{s.current ? ' (cet appareil)' : ''}</td>
					<td class="muted">{fmt.format(new Date(s.lastSeenAt))}</td>
				</tr>
			{/each}
		</tbody>
	</table>
	<form method="POST" action="?/logoutOthers">
		{#if form?.section === 'sessions' && form.done}<p class="notice">{form.done}</p>{/if}
		<button class="secondary" type="submit">Fermer les autres sessions</button>
	</form>

	{#if data.backupCodesLeft !== null}
		<h2>Codes de secours</h2>
		<p class="muted">{data.backupCodesLeft} code(s) restant(s).</p>
		{#if form?.section === 'codes' && form.codes}
			<p>
				<strong>Nouveaux codes (les anciens sont invalidés, ils ne seront plus affichés) :</strong>
			</p>
			<ul class="codes mono">
				{#each form.codes as code (code)}<li>{code}</li>{/each}
			</ul>
		{:else}
			<form method="POST" action="?/regenerate">
				<label>
					Code à 6 chiffres pour confirmer<input
						name="code"
						inputmode="numeric"
						autocomplete="one-time-code"
						required
					/>
				</label>
				{#if form?.section === 'codes' && form.error}<p class="error" role="alert">
						{form.error}
					</p>{/if}
				<button class="secondary" type="submit">Régénérer les codes de secours</button>
			</form>
		{/if}
	{/if}

	<h2>Session</h2>
	<form method="POST" action="/logout">
		<div><button class="secondary" type="submit">Déconnexion</button></div>
	</form>
</main>
