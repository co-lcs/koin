<script lang="ts">
	import type { PageProps } from './$types';
	import Button from '#lib/components/Button.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import { THEME_OPTIONS } from '#lib/theme.js';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { addPasskey, passkeysSupported } from '#lib/passkey-client.js';
	import { MAX_PASSKEYS } from '#lib/passkey.js';
	import { ALERT_KINDS, ALERT_LABELS } from '#lib/push.js';
	import {
		dropLocalSubscription,
		enablePush,
		needsInstall,
		pushSupported,
		thisDeviceHash
	} from '#lib/push-client.js';
	let { data, form }: PageProps = $props();
	let theme = $derived(data.theme ?? '');
	// Live preview, and keeps <html> right after a save (the server rendered it with the old value).
	$effect(() => {
		if (theme) document.documentElement.dataset.theme = theme;
		else delete document.documentElement.dataset.theme;
	});
	let supported = $state(false);
	let passkeyName = $state('');
	let passkeyBusy = $state(false);
	let passkeyMessage = $state<{ error?: string; done?: string }>({});
	let pushOk = $state(false);
	let installFirst = $state(false);
	let thisDevice = $state<string | null>(null);
	let pushBusy = $state(false);
	let pushError = $state('');
	const subscribedHere = $derived(
		thisDevice !== null && data.push.devices.some((d) => d.hash === thisDevice)
	);
	onMount(async () => {
		supported = passkeysSupported();
		pushOk = pushSupported();
		installFirst = pushOk && needsInstall();
		if (pushOk && !installFirst) thisDevice = await thisDeviceHash().catch(() => null);
	});

	async function turnOn() {
		pushBusy = true;
		pushError = (await enablePush(data.push.publicKey)) ?? '';
		if (!pushError) {
			thisDevice = await thisDeviceHash();
			await invalidateAll();
		}
		pushBusy = false;
	}
	async function turnOff(hash: string) {
		// The server row is removed by the form; this drops the browser's own subscription.
		if (hash === thisDevice) {
			await dropLocalSubscription();
			thisDevice = null;
		}
	}

	async function createPasskey() {
		passkeyBusy = true;
		passkeyMessage = {};
		const error = await addPasskey(passkeyName);
		if (error) passkeyMessage = { error };
		else {
			passkeyName = '';
			passkeyMessage = { done: 'Passkey ajoutée.' };
			await invalidateAll();
		}
		passkeyBusy = false;
	}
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

	<h2>Passkeys</h2>
	<p class="muted">
		Une passkey permet de se connecter avec l’empreinte, le visage ou le code de l’appareil, sans
		mot de passe. Le mot de passe et le code à usage unique restent disponibles en secours.
	</p>
	{#if data.passkeys.length}
		<ul class="passkeys" aria-label="Passkeys enregistrées">
			{#each data.passkeys as p (p.id)}
				<li>
					<form method="POST" action="?/renamePasskey" class="rename">
						<input type="hidden" name="id" value={p.id} />
						<input
							name="name"
							value={p.name}
							maxlength="40"
							aria-label="Nom de la passkey {p.name}"
						/>
						<Button type="submit" size="sm" variant="ghost">Renommer</Button>
					</form>
					<span class="muted">
						Créée le {fmt.format(new Date(p.createdAt))}{p.lastUsedAt
							? ` · utilisée le ${fmt.format(new Date(p.lastUsedAt))}`
							: ' · jamais utilisée'}
					</span>
					<form method="POST" action="?/removePasskey">
						<input type="hidden" name="id" value={p.id} />
						<Button type="submit" size="sm" variant="ghost">Supprimer</Button>
					</form>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="muted">Aucune passkey pour l’instant.</p>
	{/if}
	{#if form?.section === 'passkeys'}
		{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
		{#if form.done}<p class="notice" role="status">{form.done}</p>{/if}
	{/if}
	{#if supported && data.passkeys.length < MAX_PASSKEYS}
		<form
			onsubmit={(e) => {
				e.preventDefault();
				createPasskey();
			}}
		>
			<label>
				Nom de l’appareil
				<input bind:value={passkeyName} maxlength="40" placeholder="Téléphone, ordinateur…" />
			</label>
			{#if passkeyMessage.error}<p class="error" role="alert">{passkeyMessage.error}</p>{/if}
			{#if passkeyMessage.done}<p class="notice" role="status">{passkeyMessage.done}</p>{/if}
			<div>
				<Button type="submit" size="sm" disabled={passkeyBusy}>Ajouter une passkey</Button>
			</div>
		</form>
	{:else if !supported}
		<p class="muted">Ce navigateur ne gère pas les passkeys.</p>
	{/if}

	{#if data.push.enabled}
		<h2>Notifications</h2>
		<p class="muted">
			Une notification peut afficher des montants sur l’écran verrouillé de l’appareil. Désactive un
			type d’alerte ou l’appareil si tu ne le souhaites pas.
		</p>
		{#if installFirst}
			<p class="notice">
				Sur iPhone et iPad, ajoute d’abord Koin à l’écran d’accueil (Partager, puis « Sur l’écran
				d’accueil ») et ouvre-le depuis là pour activer les notifications.
			</p>
		{:else if !pushOk}
			<p class="muted">Ce navigateur ne gère pas les notifications.</p>
		{:else if !subscribedHere}
			<div>
				<Button type="button" size="sm" onclick={turnOn} disabled={pushBusy}>
					Activer sur cet appareil
				</Button>
			</div>
			{#if pushError}<p class="error" role="alert">{pushError}</p>{/if}
		{/if}

		{#if data.push.devices.length}
			<ul class="passkeys" aria-label="Appareils notifiés">
				{#each data.push.devices as d (d.id)}
					<li>
						<strong>{d.label}{d.hash === thisDevice ? ' (cet appareil)' : ''}</strong>
						<span class="muted">
							Ajouté le {fmt.format(new Date(d.createdAt))}{d.lastSuccessAt
								? ` · dernière notification le ${fmt.format(new Date(d.lastSuccessAt))}`
								: ''}
						</span>
						<form
							method="POST"
							action="?/removeDevice"
							onsubmit={async (e) => {
								if (d.hash !== thisDevice) return;
								// Drop the browser's own subscription first, then send the form.
								e.preventDefault();
								const form = e.currentTarget;
								await turnOff(d.hash);
								form.requestSubmit();
							}}
						>
							<input type="hidden" name="id" value={d.id} />
							<Button type="submit" size="sm" variant="ghost">Retirer</Button>
						</form>
					</li>
				{/each}
			</ul>

			<form method="POST" action="?/alerts" class="alerts">
				{#each ALERT_KINDS as kind (kind)}
					<label class="check">
						<input type="checkbox" name={kind} checked={data.push.settings[kind]} />
						<span>
							{ALERT_LABELS[kind].title}
							<small class="muted">{ALERT_LABELS[kind].hint}</small>
						</span>
					</label>
				{/each}
				<div><Button type="submit" size="sm">Enregistrer</Button></div>
			</form>
			<form method="POST" action="?/testPush">
				<div>
					<Button type="submit" size="sm" variant="ghost">Envoyer une notification de test</Button>
				</div>
			</form>
		{/if}
		{#if form?.section === 'alerts'}
			{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
			{#if form.done}<p class="notice" role="status">{form.done}</p>{/if}
		{/if}
	{/if}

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

<style>
	.passkeys {
		list-style: none;
		padding: 0;
		margin: 0 0 var(--space-4, 1rem);
		display: grid;
		gap: var(--space-3, 0.75rem);
	}
	.passkeys li {
		display: grid;
		gap: 0.25rem;
		padding-bottom: var(--space-3, 0.75rem);
		border-bottom: 1px solid var(--line, currentColor);
	}
	.alerts {
		display: grid;
		gap: 0.75rem;
	}
	.check {
		display: flex;
		gap: 0.75rem;
		align-items: flex-start;
	}
	.check small {
		display: block;
	}
	.rename {
		display: flex;
		gap: 0.5rem;
		align-items: center;
	}
	.rename input {
		flex: 1;
	}
</style>
