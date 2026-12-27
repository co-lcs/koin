import { expect, test, type Page } from '@playwright/test';
import { ORIGIN, enrol, newPage } from './helpers';

const mael = 'Mael';
const nina = 'Nina';

/** A software authenticator that behaves like a phone's: resident keys, user verification done. */
async function virtualAuthenticator(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: true
		}
	});
	return cdp;
}

async function addPasskey(page: Page, name: string) {
	await page.goto('/account');
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Nom de l’appareil').fill(name);
	await page.getByRole('button', { name: 'Ajouter une passkey' }).click();
	await expect(page.getByText('Passkey ajoutée.')).toBeVisible();
}

async function signOut(page: Page) {
	await page.goto('/account');
	await page.getByRole('button', { name: 'Déconnexion' }).click();
	await expect(page).toHaveURL(/\/login/);
}

test.describe.serial('passkeys', () => {
	let page: Page;
	let other: Page;

	test('add a passkey, then sign in with it alone', async ({ browser }) => {
		page = await newPage(browser);
		await virtualAuthenticator(page);
		await enrol(page, mael);
		await addPasskey(page, 'Téléphone de Mael');
		const list = page.getByRole('list', { name: 'Passkeys enregistrées' });
		await expect(list).toContainText('jamais utilisée');
		await expect(list.getByRole('textbox')).toHaveValue('Téléphone de Mael');

		await signOut(page);
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Connexion avec une passkey' }).click();
		// No email, no password, no code: a complete session.
		await expect(page).toHaveURL(ORIGIN + '/');
		await page.goto('/account');
		await expect(page.getByRole('heading', { name: 'Mon compte' })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Passkeys enregistrées' })).not.toContainText(
			'jamais utilisée'
		);
	});

	test('the same device cannot be registered twice', async () => {
		await page.goto('/account');
		await page.waitForLoadState('networkidle');
		await page.getByLabel('Nom de l’appareil').fill('Doublon');
		await page.getByRole('button', { name: 'Ajouter une passkey' }).click();
		await expect(page.getByText('Cet appareil a déjà une passkey')).toBeVisible();
	});

	test('another user can neither see nor remove it', async ({ browser }) => {
		other = await newPage(browser);
		await enrol(other, nina);
		await other.goto('/account');
		await expect(other.getByText('Aucune passkey pour l’instant.')).toBeVisible();

		const id = await page.locator('form[action="?/removePasskey"] input[name="id"]').inputValue();
		const res = await other.request.post('/account?/removePasskey', {
			form: { id },
			headers: { origin: ORIGIN, 'x-sveltekit-action': 'true' }
		});
		expect(await res.text()).toContain('Passkey introuvable.');
		await page.reload();
		await expect(page.getByRole('list', { name: 'Passkeys enregistrées' })).toBeVisible();
	});

	test('endpoints refuse a request that does not come from our origin', async () => {
		for (const path of ['/login/passkey/options', '/login/passkey/verify']) {
			const res = await other.request.post(path, {
				data: {},
				headers: { origin: 'https://evil.example' }
			});
			expect(res.status()).toBe(403);
		}
		const res = await other.request.post('/account/passkeys/options', { data: {} });
		expect(res.status()).toBe(403);
	});

	test('a forged answer is refused, however often it is sent', async () => {
		const first = await other.request.post('/login/passkey/options', {
			data: {},
			headers: { origin: ORIGIN }
		});
		const { challengeId } = await first.json();
		const bogus = {
			id: 'AAAA',
			rawId: 'AAAA',
			type: 'public-key',
			response: {},
			clientExtensionResults: {}
		};
		const a = await other.request.post('/login/passkey/verify', {
			data: { challengeId, response: bogus },
			headers: { origin: ORIGIN }
		});
		expect(a.status()).toBe(400);
		// The challenge is gone after the first attempt, whatever its outcome.
		const stored = await other.request.post('/login/passkey/verify', {
			data: { challengeId, response: bogus },
			headers: { origin: ORIGIN }
		});
		expect(stored.status()).toBe(400);
	});

	test('rename, then remove: the passkey no longer signs in', async () => {
		await page.goto('/account');
		await page.waitForLoadState('networkidle');
		const field = page.getByRole('textbox', { name: /Nom de la passkey/ });
		await field.fill('Ancien téléphone');
		await page.getByRole('button', { name: 'Renommer' }).click();
		await expect(page.getByText('Passkey renommée.')).toBeVisible();
		await expect(page.getByRole('textbox', { name: /Nom de la passkey/ })).toHaveValue(
			'Ancien téléphone'
		);

		await page.getByRole('button', { name: 'Supprimer', exact: true }).first().click();
		await expect(page.getByText('Passkey supprimée.')).toBeVisible();
		await expect(page.getByText('Aucune passkey pour l’instant.')).toBeVisible();

		await signOut(page);
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Connexion avec une passkey' }).click();
		await expect(page.getByRole('alert')).toContainText('Connexion par passkey impossible.');
		await expect(page).toHaveURL(/\/login/);
	});
});
