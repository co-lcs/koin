import { expect, test, type Page } from '@playwright/test';
import { todayParis } from '../src/lib/dates';
import { createAccount, enrol, newPage, openAdd, run, typeAmount } from './helpers';

// Unique display names: the test database may hold users from earlier runs.
const ritaName = `Rita${run}`;
const tomName = `Tom${run}`;
const year = todayParis().slice(0, 4);
const THIS_YEAR = `du=${year}-01-01&au=${year}-12-31`;

async function createCategory(page: Page, name: string) {
	await page.goto('/categories/nouvelle');
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Nom de la catégorie').fill(name);
	await page.getByRole('button', { name: 'Créer la catégorie' }).click();
	await expect(page).toHaveURL(/\/categories$/);
}

async function add(
	page: Page,
	opts: { keys: string; account: string; note?: string; category?: string; income?: boolean }
) {
	await openAdd(page);
	if (opts.income) await page.getByRole('button', { name: 'Revenu' }).click();
	await typeAmount(page, opts.keys);
	await page.locator('select[name="accountId"]').selectOption({ label: opts.account });
	if (opts.category) await page.getByLabel('Catégorie').selectOption({ label: opts.category });
	if (opts.note) await page.getByLabel('Note (facultatif)').fill(opts.note);
	await page.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page).toHaveURL(/\/\?compte=/);
}

const csvOf = async (page: Page, query = THIS_YEAR) => {
	const res = await page.request.get(`/export?${query}`);
	return { res, body: await res.text() };
};

test.describe.serial('charts and CSV export', () => {
	let rita: Page;
	let tom: Page;

	test('set-up: two users, a private category, a shared account', async ({ browser }) => {
		rita = await newPage(browser);
		tom = await newPage(browser);
		await enrol(rita, ritaName);
		await enrol(tom, tomName);

		await createAccount(rita, 'Courant R', { balance: '1000' });
		await createAccount(rita, 'Partagé R', { shareWith: tomName });
		await createAccount(tom, 'Courant T');
		await createCategory(rita, 'Loisirs R');

		await add(rita, { keys: '30,5', account: 'Courant R', note: '=1+1', category: 'Loisirs R' });
		await add(rita, { keys: '20', account: 'Courant R', note: 'Pain ; lait' });
		await add(rita, { keys: '100', account: 'Courant R', note: 'Salaire', income: true });
		await add(rita, { keys: '40', account: 'Partagé R', note: 'Cinéma', category: 'Loisirs R' });
		await add(tom, { keys: '11', account: 'Courant T', note: 'Secret de Tom' });
	});

	test('the charts page shows the four charts with their text alternatives', async () => {
		await rita.goto('/graphes');
		await rita.waitForLoadState('networkidle');
		for (const name of [
			'Patrimoine',
			'Dépenses par catégorie',
			'Prévu et réel',
			'Où va l’argent',
			'Exporter'
		])
			await expect(rita.getByRole('region', { name })).toBeVisible();

		// 1 000 + 100 − 30,50 − 20 on "Courant R", − 40 on the shared account (the whole amount).
		const worth = rita.getByRole('region', { name: 'Patrimoine' });
		await worth.getByText('Voir les valeurs').click();
		await expect(worth.getByRole('row').last()).toContainText(/1\s009,50/);

		const categories = rita.getByRole('region', { name: 'Dépenses par catégorie' });
		await expect(categories.locator('svg').first()).toBeVisible();
		await categories.getByText('Voir les valeurs').click();
		// 30,50 + 20,00 on her own account, plus her half (20,00) of the shared 40 €.
		await expect(categories.getByRole('row', { name: /Loisirs R/ })).toContainText('50,50');
		await expect(categories.getByRole('row', { name: /Total/ })).toContainText('70,50');

		const flow = rita.getByRole('region', { name: 'Où va l’argent' });
		await expect(flow.locator('svg').first()).toBeVisible();
		await flow.getByText('Voir les valeurs').click();
		await expect(flow.getByRole('row', { name: /Revenus → Reste/ })).toContainText('29,50');

		// No budget has been planned yet.
		await expect(rita.getByText('Pas encore de budget')).toBeVisible();
	});

	test('the period can be changed', async () => {
		await rita.getByRole('button', { name: '12 mois' }).click();
		await expect(rita).toHaveURL(/periode=12/);
		await expect(rita.getByRole('region', { name: 'Patrimoine' })).toBeVisible();
	});

	test('another member sees only their own share, and no private category name', async () => {
		await tom.goto('/graphes');
		await tom.waitForLoadState('networkidle');
		const categories = tom.getByRole('region', { name: 'Dépenses par catégorie' });
		await categories.getByText('Voir les valeurs').click();
		// Tom's own expense (11 €) and half of the shared one (20 €) under a category he cannot see.
		await expect(categories.getByRole('row', { name: /Autres/ })).toContainText('20,00');
		await expect(categories.getByRole('row', { name: /Total/ })).toContainText('31,00');
		await expect(tom.getByText('Loisirs R')).toHaveCount(0);
	});

	test('the CSV holds the operations of its owner, with the right format', async () => {
		const { res, body } = await csvOf(rita);
		expect(res.status()).toBe(200);
		expect(res.headers()['content-type']).toContain('text/csv');
		expect(res.headers()['content-disposition']).toContain('attachment');
		expect(res.headers()['content-disposition']).not.toContain(ritaName);
		expect(res.headers()['cache-control']).toContain('no-store');

		expect(body.startsWith('\uFEFFDate;Compte;Type;Montant (€);Ma part (€);')).toBe(true);
		expect(body).toContain('\r\n');
		// A formula typed in a note is defused; a separator forces quotes.
		expect(body).toContain("'=1+1");
		expect(body).toContain('"Pain ; lait"');
		expect(body).toMatch(/;Dépense;-30,50;-30,50;Loisirs R;/);
		expect(body).toMatch(/;Revenu;100,00;;/);
		// A shared expense: the whole amount, and her half.
		expect(body).toMatch(/Partagé R;Dépense;-40,00;-20,00;Loisirs R;/);
		expect(body).not.toContain('Secret de Tom');
	});

	test('the CSV of another member hides the private category and other people’s data', async () => {
		const { body } = await csvOf(tom);
		expect(body).toContain('Secret de Tom');
		expect(body).toMatch(/Partagé R;Dépense;-40,00;-20,00;;/);
		expect(body).not.toContain('Loisirs R');
		expect(body).not.toContain('Pain ; lait');
		expect(body).not.toContain('Courant R');
	});

	test('invalid periods are refused, and a signed-out visitor is sent to the login', async ({
		browser
	}) => {
		expect((await rita.request.get('/export?du=2026-13-01&au=2026-12-31')).status()).toBe(400);
		expect((await rita.request.get('/export?du=2026-12-31&au=2026-01-01')).status()).toBe(400);
		expect((await rita.request.get('/export?du=1900-01-01&au=2026-12-31')).status()).toBe(400);

		const anonymous = await browser.newContext();
		const res = await anonymous.request.get('/export', { maxRedirects: 0 });
		expect([302, 303]).toContain(res.status());
		expect(res.headers()['location']).toContain('/login');
		await anonymous.close();
	});
});
