import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, type Browser, type Page } from '@playwright/test';
import { codeForStep, stepAt } from '../src/lib/server/auth/totp';

export const ORIGIN = 'http://localhost:4173';
export const run = Date.now();

/** Creates a user through the real invitation flow and leaves the page logged in. */
export async function enrol(page: Page, name: string): Promise<void> {
	const email = `${name.toLowerCase()}-${run}@example.org`;
	const password = randomBytes(18).toString('base64url');
	const out = execFileSync('node', ['scripts/create-admin.mjs', '--email', email, '--name', name], {
		env: { ...process.env, ORIGIN },
		encoding: 'utf8'
	});
	await page.goto(out.match(/(http\S+\/invite\/\S+)/)![1]);
	await page.getByLabel('Mot de passe (12').fill(password);
	await page.getByLabel('Confirmation').fill(password);
	await page.getByRole('button', { name: 'Créer mon compte' }).click();
	const secret = (await page.locator('main code').first().innerText()).replace(/\s/g, '');
	await page.getByLabel('Code à 6 chiffres').fill(codeForStep(secret, stepAt(Date.now())));
	await page.getByRole('button', { name: 'Activer' }).click();
	await page.getByRole('link', { name: /continuer/ }).click();
}

export async function newPage(browser: Browser) {
	return (await browser.newContext()).newPage();
}

export async function createAccount(
	page: Page,
	name: string,
	opts: { type?: string; balance?: string; shareWith?: string } = {}
) {
	await page.goto('/comptes/nouveau');
	// The member checkboxes are bound to state: a click before hydration would be reset.
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Nom du compte').fill(name);
	if (opts.type) await page.getByLabel('Type').selectOption({ label: opts.type });
	if (opts.balance) await page.getByLabel('Solde initial').fill(opts.balance);
	if (opts.shareWith) await page.getByLabel(opts.shareWith).check();
	await page.getByRole('button', { name: 'Créer le compte' }).click();
	await expect(page).toHaveURL(/\/comptes$/);
}

/** Opens the quick-add form and waits until it is interactive (the id is set on hydration). */
export async function openAdd(page: Page) {
	await page.goto('/ajouter');
	await expect(page.locator('input[name="id"]')).toBeAttached();
}

export async function typeAmount(page: Page, keys: string) {
	for (const k of keys) {
		await page
			.getByRole('group', { name: 'Pavé numérique' })
			.getByRole('button', { name: k === ',' ? 'Virgule' : k, exact: true })
			.click();
	}
}

export const NBSP = ' ';
export const NNBSP = ' ';
