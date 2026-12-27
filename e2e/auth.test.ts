import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { base32Decode, codeForStep, stepAt } from '../src/lib/server/auth/totp';

const ORIGIN = 'http://localhost:4173';
// Generated per run: nothing password-like is committed.
const newPassphrase = () => randomBytes(18).toString('base64url');
const COMMON_PASSWORD = readFileSync('src/lib/server/auth/common-passwords.txt', 'utf8').split(
	'\n'
)[0];
const PASSWORD = newPassphrase();
const MEMBER_PASSWORD = newPassphrase();
const run = Date.now();
const adminEmail = `admin-${run}@example.org`;
const memberEmail = `membre-${run}@example.org`;

let secret = '';
let backupCode = '';
let spareBackupCode = '';

function adminInviteLink(): string {
	const out = execFileSync(
		'node',
		['scripts/create-admin.mjs', '--email', adminEmail, '--name', 'Admin Test'],
		{ env: { ...process.env, ORIGIN }, encoding: 'utf8' }
	);
	return out.match(/(http\S+\/invite\/\S+)/)![1];
}

/** Code for the step after the current one: always newer than the one used at enrolment. */
const nextCode = () => codeForStep(secret, stepAt(Date.now()) + 1);
// The code accepted at login, kept so the replay test sends exactly that code: calling
// nextCode() again could cross a 30 s boundary and produce a new, valid one.
let usedCode = '';

async function login(page: Page, email: string, password: string) {
	await page.goto('/login');
	await page.getByLabel('Adresse email').fill(email);
	await page.getByLabel('Mot de passe').fill(password);
	await page.getByRole('button', { name: 'Se connecter' }).click();
}

test.describe.serial('authentication', () => {
	test('first admin: invitation, password, TOTP enrolment, backup codes', async ({ page }) => {
		await page.goto(adminInviteLink());
		await page.getByLabel('Mot de passe (12').fill('x'.repeat(5));
		await page.getByLabel('Confirmation').fill('x'.repeat(5));
		await page.getByRole('button', { name: 'Créer mon compte' }).click();
		// Too short: the browser blocks it (minlength) so we stay on the page.
		await expect(page).toHaveURL(/\/invite\//);

		await page.getByLabel('Mot de passe (12').fill(COMMON_PASSWORD);
		await page.getByLabel('Confirmation').fill(COMMON_PASSWORD);
		await page.getByRole('button', { name: 'Créer mon compte' }).click();
		await expect(page.getByText('trop courant')).toBeVisible();

		await page.getByLabel('Mot de passe (12').fill(PASSWORD);
		await page.getByLabel('Confirmation').fill(PASSWORD);
		await page.getByRole('button', { name: 'Créer mon compte' }).click();

		// Not exempt and not enrolled: the guard forces the setup page.
		await expect(page).toHaveURL(/\/setup-2fa$/);
		secret = (await page.locator('main code').first().innerText()).replace(/\s/g, '');
		expect(base32Decode(secret).length).toBe(20);

		await page.getByLabel('Code à 6 chiffres').fill('000000');
		await page.getByRole('button', { name: 'Activer' }).click();
		await expect(page.getByText('Code incorrect')).toBeVisible();

		await page.getByLabel('Code à 6 chiffres').fill(codeForStep(secret, stepAt(Date.now())));
		await page.getByRole('button', { name: 'Activer' }).click();
		await expect(page.getByRole('heading', { name: 'Codes de secours' })).toBeVisible();
		const codes = await page.locator('ul.codes li').allInnerTexts();
		expect(codes).toHaveLength(10);
		backupCode = codes[0];
		spareBackupCode = codes[1];

		await page.getByRole('link', { name: /continuer/ }).click();
		await expect(page).toHaveURL(/\/$/);
	});

	// Regression guard: finishing the enrolment must not rotate the TOTP secret, otherwise the
	// code from the authenticator app (same secret as above) is rejected here.
	test('login needs password then second factor', async ({ page }) => {
		await login(page, adminEmail, `${PASSWORD}-wrong`);
		await expect(page.getByText('incorrect')).toBeVisible();

		await login(page, adminEmail, PASSWORD);
		await expect(page).toHaveURL(/\/login\/totp$/);

		// Half-authenticated: protected pages stay closed.
		await page.goto('/account');
		await expect(page).toHaveURL(/\/login$/);

		await login(page, adminEmail, PASSWORD);
		await page.getByLabel('Code').fill('123456');
		await page.getByRole('button', { name: 'Valider' }).click();
		await expect(page.getByText('Code incorrect')).toBeVisible();

		usedCode = nextCode();
		await page.getByLabel('Code').fill(usedCode);
		await page.getByRole('button', { name: 'Valider' }).click();
		await expect(page).toHaveURL(/\/$/);
		await expect(page.getByRole('link', { name: 'Utilisateurs' })).toBeVisible();
	});

	test('a TOTP code cannot be replayed', async ({ page }) => {
		await login(page, adminEmail, PASSWORD);
		await page.getByLabel('Code').fill(usedCode);
		await page.getByRole('button', { name: 'Valider' }).click();
		await expect(page.getByText('Code incorrect')).toBeVisible();
	});

	test('a backup code works once', async ({ page }) => {
		await login(page, adminEmail, PASSWORD);
		await page.getByLabel('Code').fill(backupCode);
		await page.getByRole('button', { name: 'Valider' }).click();
		await expect(page).toHaveURL(/\/$/);

		await page.goto('/account');
		await page.getByRole('button', { name: 'Déconnexion' }).click();
		await login(page, adminEmail, PASSWORD);
		await page.getByLabel('Code').fill(backupCode);
		await page.getByRole('button', { name: 'Valider' }).click();
		await expect(page.getByText('Code incorrect')).toBeVisible();
	});

	test('admin invites an exempt member who never sees the 2FA setup', async ({ page, browser }) => {
		await login(page, adminEmail, PASSWORD);
		await page.getByLabel('Code').fill(spareBackupCode);
		await page.getByRole('button', { name: 'Valider' }).click();
		await expect(page).toHaveURL(/\/$/);

		await page.goto('/admin/users');
		await page.getByLabel('Nom affiché').fill('Membre Test');
		await page.getByLabel('Adresse email').fill(memberEmail);
		await page.getByLabel('Dispenser du 2FA').check();
		await page.getByRole('button', { name: 'Générer le lien d’invitation' }).click();
		const link = (await page.locator('.notice .mono').innerText()).trim();
		expect(link).toContain('/invite/');

		// Duplicate email is refused.
		await page.getByLabel('Nom affiché').fill('Autre');
		await page.getByLabel('Adresse email').fill(memberEmail);
		await page.getByRole('button', { name: 'Générer le lien d’invitation' }).click();
		await expect(page.getByText('existe déjà')).toBeVisible();

		const context = await browser.newContext();
		const member = await context.newPage();
		await member.goto(link);
		await member.getByLabel('Mot de passe (12').fill(MEMBER_PASSWORD);
		await member.getByLabel('Confirmation').fill(MEMBER_PASSWORD);
		await member.getByRole('button', { name: 'Créer mon compte' }).click();
		await expect(member).toHaveURL(/\/$/);

		// Members cannot reach the admin area.
		const res = await member.goto('/admin/users');
		expect(res?.status()).toBe(403);

		// The invitation link is single use.
		await member.goto(link);
		await expect(member.getByText('invalide ou a expiré')).toBeVisible();
		await context.close();
	});

	test('repeated failures lock the login with a clear message', async ({ page }) => {
		for (let i = 0; i < 5; i++)
			await login(page, `inconnu-${run}@example.org`, `${PASSWORD}-wrong`);
		await login(page, `inconnu-${run}@example.org`, `${PASSWORD}-wrong`);
		await expect(page.getByText('Trop de tentatives')).toBeVisible();
	});
});
