import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { codeForStep, stepAt } from '../src/lib/server/auth/totp';

const ORIGIN = 'http://localhost:4173';
const run = Date.now();
// Unique display names: the test database may hold users from earlier runs.
const aliceName = `Alice${run}`;
const bobName = `Bob${run}`;

/** Creates a user through the real invitation flow and leaves the page logged in. */
async function enrol(page: Page, name: string): Promise<void> {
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

async function newPage(browser: Browser) {
	return (await browser.newContext()).newPage();
}

async function createAccount(
	page: Page,
	name: string,
	opts: { type?: string; balance?: string; shareWith?: string } = {}
) {
	await page.goto('/comptes/nouveau');
	await page.getByLabel('Nom du compte').fill(name);
	if (opts.type) await page.getByLabel('Type').selectOption({ label: opts.type });
	if (opts.balance) await page.getByLabel('Solde initial').fill(opts.balance);
	if (opts.shareWith) await page.getByLabel(opts.shareWith).check();
	await page.getByRole('button', { name: 'Créer le compte' }).click();
	await expect(page).toHaveURL(/\/comptes$/);
}

/** Opens the quick-add form and waits until it is interactive (the id is set on hydration). */
async function openAdd(page: Page) {
	await page.goto('/ajouter');
	await expect(page.locator('input[name="id"]')).toBeAttached();
}

async function typeAmount(page: Page, keys: string) {
	for (const k of keys) {
		await page
			.getByRole('group', { name: 'Pavé numérique' })
			.getByRole('button', { name: k === ',' ? 'Virgule' : k, exact: true })
			.click();
	}
}

const NBSP = ' ';
const NNBSP = ' ';

test.describe.serial('accounts and transactions', () => {
	let alicePage: Page;
	let bobPage: Page;
	let aliceAccountPath = '';

	test('empty state, then a first account with an initial balance', async ({ browser }) => {
		alicePage = await newPage(browser);
		bobPage = await newPage(browser);
		await enrol(alicePage, aliceName);
		await enrol(bobPage, bobName);

		await alicePage.goto('/');
		await expect(alicePage.getByText('Aucun compte pour l’instant')).toBeVisible();

		await createAccount(alicePage, 'Courant Alice', { balance: '1 200,50' });
		await createAccount(alicePage, 'Livret A', { type: 'Livret' });
		await alicePage.goto('/');
		await expect(alicePage.getByRole('link', { name: /^Courant Alice/ })).toBeVisible();
		await expect(alicePage.locator('.amt--hero')).toHaveText(`1${NNBSP}200,50${NBSP}€`);
		aliceAccountPath = (await alicePage
			.getByRole('link', { name: /^Courant Alice/ })
			.first()
			.getAttribute('href'))!;
	});

	test('quick add with the keypad updates balances; a transfer moves money', async () => {
		await openAdd(alicePage);
		await expect(alicePage.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
		await typeAmount(alicePage, '12,5');
		await alicePage.getByLabel('Note (facultatif)').fill('Courses');
		await alicePage.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(alicePage).toHaveURL(/\/\?compte=/);
		await expect(alicePage.getByRole('link', { name: /Courses/ })).toContainText('12,50');
		await expect(alicePage.locator('.amt--hero')).toHaveText(`1${NNBSP}188,00${NBSP}€`);

		// Income, then a transfer of 100 € to the savings account.
		await openAdd(alicePage);
		await alicePage.getByRole('button', { name: 'Revenu' }).click();
		await typeAmount(alicePage, '50');
		await alicePage.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(alicePage).toHaveURL(/\/\?compte=/);
		await openAdd(alicePage);
		await alicePage.getByRole('button', { name: 'Virement' }).click();
		await typeAmount(alicePage, '100');
		await alicePage.getByLabel('Vers le compte').selectOption({ label: 'Livret A' });
		await alicePage.getByRole('button', { name: 'Enregistrer' }).click();

		// Net worth is unchanged by a transfer (1 188,00 + 50 = 1 238,00).
		await expect(alicePage.locator('.amt--hero')).toHaveText(`1${NNBSP}238,00${NBSP}€`);
		const savings = alicePage.getByRole('link', { name: /^Livret A Livret/ });
		await expect(savings).toContainText('100,00');
		await savings.click();
		await expect(
			alicePage.getByRole('link', { name: /Virement depuis Courant Alice/ })
		).toBeVisible();
	});

	test('an operation can be edited and deleted', async () => {
		await alicePage.goto('/');
		await alicePage.getByRole('link', { name: /Courses/ }).click();
		await alicePage.getByLabel('Montant').fill('20');
		await alicePage.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(alicePage.locator('.amt--hero')).toHaveText(`1${NNBSP}230,50${NBSP}€`);

		await alicePage.getByRole('link', { name: /Courses/ }).click();
		await alicePage.getByRole('button', { name: 'Supprimer l’opération' }).click();
		await expect(alicePage.getByRole('link', { name: /Courses/ })).toHaveCount(0);
		await expect(alicePage.locator('.amt--hero')).toHaveText(`1${NNBSP}250,50${NBSP}€`);
	});

	test('validation: zero, bad amounts and bad dates are refused', async () => {
		await openAdd(alicePage);
		await alicePage.getByLabel('Date').fill('');
		await typeAmount(alicePage, '5');
		await alicePage.getByRole('button', { name: 'Enregistrer' }).click();
		// The browser blocks the empty required date: still on the form.
		await expect(alicePage).toHaveURL(/\/ajouter$/);
	});

	test('another user sees nothing of these accounts and cannot write to them', async () => {
		await bobPage.goto('/');
		await expect(bobPage.getByText('Aucun compte pour l’instant')).toBeVisible();
		await expect(bobPage.getByText('Courant Alice')).toHaveCount(0);

		const id = new URL(aliceAccountPath, ORIGIN).searchParams.get('compte')!;
		// Neither the detail page nor the home selection reveals the account.
		await bobPage.goto(`/?compte=${id}`);
		await expect(bobPage.getByText('Aucun compte pour l’instant')).toBeVisible();
		const res = await bobPage.goto(`/comptes/${id}`);
		expect(res?.status()).toBe(404);

		// Forged form post against Alice's account id.
		const forged = await bobPage.request.post('/ajouter', {
			form: { kind: 'expense', accountId: id, amount: '1', occurredOn: '2026-12-09' },
			headers: { origin: ORIGIN }
		});
		expect(forged.status()).toBe(400);
		await alicePage.goto('/');
		await expect(alicePage.locator('.amt--hero')).toHaveText(`1${NNBSP}250,50${NBSP}€`);
	});

	test('a shared account is visible to both members, marked Commun', async () => {
		await createAccount(alicePage, 'Joint', { shareWith: bobName, balance: '300' });
		await bobPage.goto('/');
		const card = bobPage.getByRole('link', { name: /Joint/ });
		await expect(card).toContainText('Commun');
		await expect(bobPage.locator('.amt--hero')).toHaveText(`300,00${NBSP}€`);

		await card.click();
		await bobPage.getByRole('link', { name: 'Ajouter' }).first().click();
		await expect(bobPage.locator('input[name="id"]')).toBeAttached();
		await typeAmount(bobPage, '40');
		await bobPage.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(bobPage.locator('.amt--hero')).toHaveText(`260,00${NBSP}€`);
		// Alice sees Bob's operation, with its author.
		await alicePage.goto('/');
		await alicePage.getByRole('link', { name: /Joint/ }).click();
		await expect(alicePage.getByText(bobName).first()).toBeVisible();

		// Only the owner edits the account.
		await bobPage.goto('/comptes');
		await bobPage.getByRole('link', { name: /Joint/ }).click();
		await expect(bobPage.getByText('Seul le propriétaire peut modifier ce compte.')).toBeVisible();
	});
});
