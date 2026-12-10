import { expect, test, type Page } from '@playwright/test';
import { shiftMonth } from '../src/lib/budget';
import { todayParis } from '../src/lib/dates';
import { createAccount, enrol, newPage, openAdd, ORIGIN, run, typeAmount } from './helpers';

const inesName = `Ines${run}`;
const joName = `Jo${run}`;
const month = todayParis().slice(0, 7);

async function createCategory(page: Page, name: string, kind?: 'Épargne', shareWith?: string) {
	await page.goto('/categories/nouvelle');
	await page.waitForLoadState('networkidle');
	if (kind) await page.getByRole('button', { name: kind }).click();
	await page.getByLabel('Nom de la catégorie').fill(name);
	if (shareWith) await page.getByLabel(shareWith).check();
	await page.getByRole('button', { name: 'Créer la catégorie' }).click();
	await expect(page).toHaveURL(/\/categories$/);
}

async function openEnvelopes(page: Page, query = '') {
	await page.goto(`/enveloppes${query}`);
	// The sheets need the page to be interactive.
	await page.waitForLoadState('networkidle');
}

const envelope = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });

async function allocate(page: Page, name: string, amount: string) {
	await envelope(page, name).getByRole('button').click();
	await page.getByLabel('Alloué (€)').fill(amount);
	await page.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function setIncome(page: Page, amount: string) {
	await page.getByRole('button', { name: 'Modifier les revenus' }).click();
	await page.getByLabel('Montant par mois').fill(amount);
	await page.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
}

test.describe.serial('envelopes', () => {
	let ines: Page;
	let jo: Page;
	let leisureId = '';
	let inesKey = '';

	test('income, allocations, spending and savings in the personal budget', async ({ browser }) => {
		ines = await newPage(browser);
		jo = await newPage(browser);
		await enrol(ines, inesName);
		await enrol(jo, joName);
		await createAccount(ines, 'Courant I', { balance: '3000' });
		await createAccount(ines, 'Livret I', { type: 'Livret' });
		await createCategory(ines, 'Loisirs');
		await createCategory(ines, 'Vacances', 'Épargne');
		await createCategory(ines, 'Courses', undefined, joName);

		await openAdd(ines);
		await ines.locator('select[name="accountId"]').selectOption({ label: 'Courant I' });
		await typeAmount(ines, '130');
		await expect(ines.getByLabel('Catégorie').locator('option')).toHaveText([
			'Sans catégorie',
			'Courses',
			'Loisirs'
		]);
		await ines.getByLabel('Catégorie').selectOption({ label: 'Loisirs' });
		await ines.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(ines).toHaveURL(/\/\?compte=/);

		// A transfer only offers savings categories.
		await openAdd(ines);
		await ines.getByRole('button', { name: 'Virement' }).click();
		await ines.locator('select[name="accountId"]').selectOption({ label: 'Courant I' });
		await ines.getByLabel('Vers le compte').selectOption({ label: 'Livret I' });
		await expect(ines.getByLabel('Catégorie').locator('option')).toHaveText([
			'Sans catégorie',
			'Vacances'
		]);
		await ines.getByLabel('Catégorie').selectOption({ label: 'Vacances' });
		await typeAmount(ines, '50');
		await ines.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(ines).toHaveURL(/\/\?compte=/);

		await openEnvelopes(ines);
		await setIncome(ines, '2000');
		await allocate(ines, 'Loisirs', '100');
		await expect(envelope(ines, 'Loisirs')).toContainText(/dépassé de 30,00/);
		await expect(envelope(ines, 'Vacances')).toContainText(/50,00\s€ de plus que prévu/);
		await expect(envelope(ines, 'Courses')).toHaveCount(0);
		await expect(ines.locator('.amt--hero')).toHaveText(/1\s900,00/);

		inesKey = new URL(ines.url()).searchParams.get('budget')!;
		await envelope(ines, 'Loisirs').getByRole('button').click();
		const link = ines.getByRole('link', { name: 'Renommer, partager ou archiver' });
		leisureId = (await link.getAttribute('href'))!.split('/').pop()!;
		await ines.keyboard.press('Escape');

		await ines.getByRole('button', { name: 'Répartir le reste' }).click();
		await ines.getByLabel('Tout dans l’épargne').check();
		await ines.getByRole('button', { name: 'Appliquer' }).click();
		await expect(envelope(ines, 'Vacances')).toContainText(/sur 1\s900,00/);
		await expect(ines.locator('.amt--hero')).toHaveText(/^0,00/);
	});

	test('the shared budget counts private spending as a total only', async () => {
		await openAdd(ines);
		await ines.locator('select[name="accountId"]').selectOption({ label: 'Courant I' });
		await typeAmount(ines, '42');
		await ines.getByLabel('Catégorie').selectOption({ label: 'Courses' });
		await ines.getByLabel('Note (facultatif)').fill('Marché secret');
		await ines.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(ines).toHaveURL(/\/\?compte=/);

		await openEnvelopes(jo);
		await expect(jo.getByRole('listitem')).toHaveCount(0);
		await jo.getByRole('link', { name: 'Commun' }).click();
		await jo.waitForLoadState('networkidle');
		await allocate(jo, 'Courses', '300');
		await expect(envelope(jo, 'Courses')).toContainText(/reste 258,00/);
		const content = await jo.content();
		for (const secret of ['Marché secret', 'Courant I', 'Loisirs', 'Vacances'])
			expect(content).not.toContain(secret);
	});

	test('amounts carry over, last month’s overspending can be covered, the past is read-only', async () => {
		await openEnvelopes(ines, `?mois=${shiftMonth(month, 1)}`);
		await expect(envelope(ines, 'Loisirs')).toContainText(/sur 100,00/);
		await setIncome(ines, '2100');
		await ines.getByRole('button', { name: 'Répartir le reste' }).click();
		await expect(ines.getByRole('dialog')).toContainText(/Loisirs.*100,00\s€ → 130,00/);
		await ines.keyboard.press('Escape');

		// The current month keeps its own income.
		await openEnvelopes(ines);
		await expect(ines.locator('dl')).toContainText(/2\s000,00/);

		await openEnvelopes(ines, `?mois=${shiftMonth(month, -1)}`);
		await expect(ines.getByRole('button', { name: 'Modifier les revenus' })).toHaveCount(0);
		await expect(ines.getByRole('listitem')).toHaveCount(0);
	});

	test('writes are refused outside one’s envelopes and open months', async () => {
		const post = async (page: Page, action: string, form: Record<string, string>) => {
			const res = await page.request.post(`/enveloppes?/${action}`, {
				form,
				headers: { origin: ORIGIN, accept: 'application/json' }
			});
			return res.json();
		};
		const refused = { type: 'failure', status: 403 };
		const base = { month, budget: inesKey, amount: '1' };
		expect(await post(jo, 'allocate', { ...base, categoryId: leisureId })).toMatchObject(refused);
		expect(await post(jo, 'income', base)).toMatchObject(refused);
		expect(await post(jo, 'distribute', { ...base, method: 'savings' })).toMatchObject(refused);
		const past = { ...base, month: shiftMonth(month, -1), categoryId: leisureId };
		expect(await post(ines, 'allocate', past)).toMatchObject(refused);
	});
});
