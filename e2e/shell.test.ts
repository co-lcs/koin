import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { codeForStep, stepAt } from '../src/lib/server/auth/totp';

const ORIGIN = 'http://localhost:4173';
const PASSWORD = randomBytes(18).toString('base64url');
let secret = '';
const email = `shell-${Date.now()}@example.org`;

test.describe.serial('application shell', () => {
	test('navigation, then a theme that persists on the server', async ({ page }) => {
		const out = execFileSync(
			'node',
			['scripts/create-admin.mjs', '--email', email, '--name', 'Shell Test'],
			{ env: { ...process.env, ORIGIN }, encoding: 'utf8' }
		);
		await page.goto(out.match(/(http\S+\/invite\/\S+)/)![1]);
		await page.getByLabel('Mot de passe (12').fill(PASSWORD);
		await page.getByLabel('Confirmation').fill(PASSWORD);
		await page.getByRole('button', { name: 'Créer mon compte' }).click();
		secret = (await page.locator('main code').first().innerText()).replace(/\s/g, '');
		await page.getByLabel('Code à 6 chiffres').fill(codeForStep(secret, stepAt(Date.now())));
		await page.getByRole('button', { name: 'Activer' }).click();
		await page.getByRole('link', { name: /continuer/ }).click();

		// Desktop: only the side navigation is rendered visibly (the bottom bar is display: none).
		const main = page.getByRole('navigation', { name: 'Navigation principale' });
		await expect(main).toHaveCount(1);
		await expect(main.getByRole('link', { name: 'Comptes' })).toBeVisible();
		await main.getByRole('link', { name: 'Comptes' }).click();
		await expect(page).toHaveURL(/\/comptes$/);
		await expect(main.getByRole('link', { name: 'Comptes' })).toHaveAttribute(
			'aria-current',
			'page'
		);

		// No theme chosen: nothing forced on <html>.
		await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
		await page.goto('/account');
		await page.getByRole('button', { name: 'Nuit' }).click();
		await page.getByRole('button', { name: 'Enregistrer' }).first().click();
		await expect(page.getByText('Thème enregistré.')).toBeVisible();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'nuit');

		// Served by the server on a fresh load (no flash).
		await page.reload();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'nuit');
	});

	test('mobile: bottom bar with the central add button', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto('/login');
		await page.getByLabel('Adresse email').fill(email);
		await page.getByLabel('Mot de passe').fill(PASSWORD);
		await page.getByRole('button', { name: 'Se connecter' }).click();
		// The code of the next time step: newer than the one used at enrolment.
		await page.getByLabel('Code').fill(codeForStep(secret, stepAt(Date.now()) + 1));
		await page.getByRole('button', { name: 'Valider' }).click();
		await expect(page).toHaveURL(/\/$/);

		const bar = page.getByRole('navigation', { name: 'Navigation principale' });
		await expect(bar).toHaveCount(1);
		await expect(bar.getByRole('link', { name: 'Ajouter une opération' })).toBeVisible();
		await expect(bar.getByRole('link', { name: 'Accueil' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await bar.getByRole('link', { name: 'Ajouter une opération' }).click();
		await expect(page).toHaveURL(/\/ajouter$/);
		// The saved theme applies on every device.
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'nuit');
	});
});
