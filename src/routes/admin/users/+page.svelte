<script lang="ts">
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Utilisateurs · Koin</title></svelte:head>

<main class="wide">
	<h1>Utilisateurs</h1>

	{#if form?.link}
		<div class="notice">
			<p><strong>Lien pour {form.linkFor}</strong> (usage unique, à transmettre vous-même) :</p>
			<p class="mono">{form.link}</p>
		</div>
	{/if}
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}

	<table>
		<thead><tr><th>Utilisateur</th><th>État</th><th>2FA</th><th></th></tr></thead>
		<tbody>
			{#each data.users as u (u.id)}
				<tr>
					<td>
						{u.displayName}<br /><span class="muted">
							{u.email} · {u.role === 'admin' ? 'admin' : 'membre'}
						</span>
					</td>
					<td>{u.disabledAt ? 'désactivé' : u.hasPassword ? 'actif' : 'invitation en attente'}</td>
					<td>{u.totpEnabledAt ? 'activée' : u.totpExempt ? 'dispensé' : 'à configurer'}</td>
					<td>
						<form method="POST" action="?/reset">
							<input type="hidden" name="userId" value={u.id} />
							<input type="hidden" name="email" value={u.email} />
							<button class="secondary" type="submit">
								{u.hasPassword ? 'Lien de réinitialisation' : 'Nouveau lien d’invitation'}
							</button>
						</form>
						<form method="POST" action="?/exempt">
							<input type="hidden" name="userId" value={u.id} />
							<input type="hidden" name="exempt" value={u.totpExempt ? '0' : '1'} />
							<button class="secondary" type="submit">
								{u.totpExempt ? 'Exiger le 2FA' : 'Dispenser du 2FA'}
							</button>
						</form>
						<form method="POST" action="?/disable">
							<input type="hidden" name="userId" value={u.id} />
							<input type="hidden" name="disabled" value={u.disabledAt ? '0' : '1'} />
							<button class={u.disabledAt ? 'secondary' : 'danger'} type="submit">
								{u.disabledAt ? 'Réactiver' : 'Désactiver'}
							</button>
						</form>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>

	<h2>Inviter quelqu’un</h2>
	<form method="POST" action="?/invite">
		<label>Nom affiché<input name="name" required maxlength="80" /></label>
		<label>Adresse email<input name="email" type="email" required /></label>
		<label>
			Rôle
			<select name="role">
				<option value="member">Membre</option><option value="admin">Administrateur</option>
			</select>
		</label>
		<label class="inline"><input type="checkbox" name="exempt" /> Dispenser du 2FA</label>
		<button type="submit">Générer le lien d’invitation</button>
	</form>
</main>
