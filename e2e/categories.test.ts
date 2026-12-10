import { expect, test, type Page } from '@playwright/test';
import { createAccount, enrol, newPage, openAdd, ORIGIN, run, typeAmount } from './helpers';

const aliceName = `Carla${run}`;
const bobName = `Dan${run}`;

async function createCategory(
	page: Page,
	name: string,
	opts: { income?: boolean; shareWith?: string } = {}
) {
	await page.goto('/categories/nouvelle');
	// Hydrated pages only: the kind switch is a button.
	await page.waitForLoadState('networkidle');
	if (opts.income) await page.getByRole('button', { name: 'Revenu' }).click();
	await page.getByLabel('Nom de la catégorie').fill(name);
	if (opts.shareWith) await page.getByLabel(opts.shareWith).check();
	await page.getByRole('button', { name: 'Créer la catégorie' }).click();
	await expect(page).toHaveURL(/\/categories$/);
}

async function addExpense(page: Page, amount: string, category: string, note: string) {
	await openAdd(page);
	await page.locator('select[name="accountId"]').selectOption({ label: 'Commun C' });
	await typeAmount(page, amount);
	await page.getByLabel('Catégorie').selectOption({ label: category });
	await page.getByLabel('Note (facultatif)').fill(note);
	await page.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page).toHaveURL(/\/\?compte=/);
}

test.describe.serial('categories', () => {
	let carla: Page;
	let dan: Page;
	let privatePath = '';

	test('two levels, kinds, and the choice at entry', async ({ browser }) => {
		carla = await newPage(browser);
		dan = await newPage(browser);
		await enrol(carla, aliceName);
		await enrol(dan, bobName);
		await createAccount(carla, 'Commun C', { shareWith: bobName });

		await createCategory(carla, 'Courses', { shareWith: bobName });
		await createCategory(carla, 'Cadeaux');
		await createCategory(carla, 'Salaire', { income: true });

		await carla.getByRole('link', { name: /Courses/ }).click();
		await carla.getByLabel('Nouvelle sous-catégorie').fill('Marché');
		await carla.getByRole('button', { name: 'Ajouter la sous-catégorie' }).click();
		await expect(carla.getByRole('link', { name: 'Marché' })).toBeVisible();

		await openAdd(carla);
		const select = carla.getByLabel('Catégorie');
		await expect(select.locator('option')).toHaveText([
			'Sans catégorie',
			'Cadeaux',
			'Courses',
			'Courses › Marché'
		]);
		await carla.getByRole('button', { name: 'Revenu' }).click();
		await expect(select.locator('option')).toHaveText(['Sans catégorie', 'Salaire']);
		await carla.getByRole('button', { name: 'Virement' }).click();
		await expect(select).toHaveCount(0);
	});

	test('a private category stays hidden from the other member, and survives their edit', async () => {
		await addExpense(carla, '8', 'Courses › Marché', 'Légumes');
		await addExpense(carla, '30', 'Cadeaux', 'Surprise');
		await expect(carla.getByRole('link', { name: /Surprise/ })).toContainText('Cadeaux');

		await dan.goto('/');
		await expect(dan.getByRole('link', { name: /Légumes/ })).toContainText('Courses › Marché');
		await expect(dan.getByRole('link', { name: /Surprise/ })).toBeVisible();
		await expect(dan.getByText('Cadeaux')).toHaveCount(0);

		await dan.getByRole('link', { name: /Surprise/ }).click();
		expect(await dan.content()).not.toContain('Cadeaux');
		await expect(dan.getByLabel('Catégorie')).toHaveValue('keep');
		await dan.getByLabel('Montant').fill('31');
		await dan.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(dan).toHaveURL(/\/\?compte=/);

		await carla.goto('/');
		await expect(carla.getByRole('link', { name: /Surprise/ })).toContainText('Cadeaux');
		await expect(carla.getByRole('link', { name: /Surprise/ })).toContainText('31,00');
	});

	test('another user cannot see, change or use a private category', async () => {
		await carla.goto('/categories');
		privatePath = (await carla.getByRole('link', { name: 'Cadeaux' }).getAttribute('href'))!;
		const url = new URL(privatePath, `${ORIGIN}/categories`);
		const id = url.pathname.split('/').pop()!;

		expect((await dan.goto(url.pathname))?.status()).toBe(404);
		const rename = await dan.request.post(`${url.pathname}?/update`, {
			form: { name: 'Pirate' },
			headers: { origin: ORIGIN, accept: 'application/json' }
		});
		expect(await rename.json()).toMatchObject({ type: 'failure', status: 403 });

		await openAdd(dan);
		const account = await dan.locator('select[name="accountId"]').inputValue();
		const forged = await dan.request.post('/ajouter', {
			form: {
				kind: 'expense',
				accountId: account,
				categoryId: id,
				amount: '1',
				occurredOn: '2026-12-09'
			},
			headers: { origin: ORIGIN, accept: 'application/json' }
		});
		expect(await forged.json()).toMatchObject({ type: 'failure', status: 400 });
	});

	test('a shared member uses but does not edit; archiving keeps past operations', async () => {
		await dan.goto('/categories');
		await dan.getByRole('link', { name: /Courses/ }).click();
		await expect(
			dan.getByText('Seul le propriétaire peut modifier cette catégorie.')
		).toBeVisible();

		await carla.goto('/categories');
		await carla.getByRole('link', { name: /Courses/ }).click();
		await carla.getByRole('button', { name: 'Archiver la catégorie' }).click();
		await openAdd(carla);
		await expect(carla.getByLabel('Catégorie').locator('option')).toHaveText([
			'Sans catégorie',
			'Cadeaux'
		]);

		// The archived category is still shown and kept when the operation is edited.
		await carla.goto('/');
		await carla.getByRole('link', { name: /Légumes/ }).click();
		await carla.getByLabel('Montant').fill('9');
		await carla.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(carla.getByRole('link', { name: /Légumes/ })).toContainText('Courses › Marché');
	});
});
