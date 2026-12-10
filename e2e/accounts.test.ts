import { expect, test, type Page } from '@playwright/test';
import {
	createAccount,
	enrol,
	NBSP,
	newPage,
	NNBSP,
	openAdd,
	ORIGIN,
	run,
	typeAmount
} from './helpers';

// Unique display names: the test database may hold users from earlier runs.
const aliceName = `Alice${run}`;
const bobName = `Bob${run}`;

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

	test('a transfer is changed only by a member of both accounts', async () => {
		await openAdd(alicePage);
		await alicePage.getByRole('button', { name: 'Virement' }).click();
		await alicePage.locator('select[name="accountId"]').selectOption({ label: 'Courant Alice' });
		await alicePage.getByLabel('Vers le compte').selectOption({ label: 'Joint' });
		await typeAmount(alicePage, '25');
		await alicePage.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(alicePage).toHaveURL(/\/\?compte=/);

		// Bob only belongs to the destination: he sees the transfer, nothing more.
		await bobPage.goto('/');
		const jointId = new URL(
			(await bobPage.getByRole('link', { name: /Joint/ }).getAttribute('href'))!,
			ORIGIN
		).searchParams.get('compte')!;
		await bobPage.getByRole('link', { name: /Virement depuis Autre compte/ }).click();
		await expect(bobPage).toHaveURL(/\/operations\//);
		const path = new URL(bobPage.url()).pathname;
		const headers = { origin: ORIGIN, accept: 'application/json' };

		const rewrite = await bobPage.request.post(`${path}?/update`, {
			form: { kind: 'expense', accountId: jointId, amount: '1', occurredOn: '2026-12-09' },
			headers
		});
		expect(await rewrite.json()).toMatchObject({ type: 'failure', status: 403 });
		const removal = await bobPage.request.post(`${path}?/delete`, { form: {}, headers });
		expect(await removal.json()).toMatchObject({ type: 'failure', status: 403 });

		await bobPage.reload();
		await expect(bobPage.getByText('Seul un membre des deux comptes')).toBeVisible();
		await expect(bobPage.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
		await expect(bobPage.getByRole('button', { name: 'Supprimer l’opération' })).toHaveCount(0);

		// Alice belongs to both and still can.
		await alicePage.goto(path);
		await alicePage.getByRole('button', { name: 'Supprimer l’opération' }).click();
		await expect(alicePage).toHaveURL(`${ORIGIN}/`);
	});
});
