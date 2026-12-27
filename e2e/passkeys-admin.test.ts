import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { enrol, newPage, run } from './helpers';

const lou = 'Lou';
const max = 'Max';
const maxRow = (admin: Page) => admin.locator('tr', { hasText: `max-${run}@example.org` });

/** A software authenticator that behaves like a phone's, kept by the browser context. */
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
}

async function passkeySignIn(page: Page) {
	await page.goto('/login');
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'Connexion avec une passkey' }).click();
}

test.describe.serial('passkeys and admin actions', () => {
	let admin: Page;
	let member: Page;

	test('a disabled user is refused by passkey, and signs in again once re-enabled', async ({
		browser
	}) => {
		admin = await newPage(browser);
		await enrol(admin, lou);

		member = await newPage(browser);
		await virtualAuthenticator(member);
		await enrol(member, max);
		await member.goto('/account');
		await member.waitForLoadState('networkidle');
		await member.getByLabel('Nom de l’appareil').fill('Téléphone de Max');
		await member.getByRole('button', { name: 'Ajouter une passkey' }).click();
		await expect(member.getByText('Passkey ajoutée.')).toBeVisible();

		await admin.goto('/admin/users');
		await maxRow(admin).getByRole('button', { name: 'Désactiver' }).click();
		await expect(maxRow(admin)).toContainText('désactivé');

		// Disabling closed Max's session, and the passkey is no longer accepted.
		await passkeySignIn(member);
		await expect(member.getByRole('alert')).toContainText('Connexion par passkey impossible.');
		await expect(member).toHaveURL(/\/login/);

		await maxRow(admin).getByRole('button', { name: 'Réactiver' }).click();
		await expect(maxRow(admin)).not.toContainText('désactivé');
		await passkeySignIn(member);
		await expect(member).toHaveURL(/\/$/);
	});

	test('a reset link removes the passkeys once it is used', async () => {
		await admin.goto('/admin/users');
		await maxRow(admin).getByRole('button', { name: 'Lien de réinitialisation' }).click();
		const link = (await admin.locator('.notice .mono').innerText()).trim();
		expect(link).toContain('/reset/');

		const password = randomBytes(18).toString('base64url');
		await member.goto(link);
		await member.getByLabel('Mot de passe (12').fill(password);
		await member.getByLabel('Confirmation').fill(password);
		await member.getByRole('button', { name: 'Enregistrer' }).click();

		await passkeySignIn(member);
		await expect(member.getByRole('alert')).toContainText('Connexion par passkey impossible.');
	});
});
