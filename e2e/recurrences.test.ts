import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { todayParis } from '../src/lib/dates';
import { createAccount, enrol, newPage, openAdd, ORIGIN, run, typeAmount } from './helpers';

const gilName = `Gil${run}`;
const hanaName = `Hana${run}`;
const today = todayParis();
const inDays = (n: number) => shift(n);
const shift = (days: number) =>
	new Date(Date.parse(`${today}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

async function addRepeated(
	page: Page,
	amount: string,
	note: string,
	opts: { date?: string; account?: string; to?: string } = {}
) {
	await openAdd(page);
	if (opts.to) await page.getByRole('button', { name: 'Virement' }).click();
	if (opts.account)
		await page.locator('select[name="accountId"]').selectOption({ label: opts.account });
	if (opts.to) await page.getByLabel('Vers le compte').selectOption({ label: opts.to });
	await typeAmount(page, amount);
	await page.getByLabel('Note (facultatif)').fill(note);
	if (opts.date) await page.getByLabel('Date').fill(opts.date);
	await page.getByLabel('Répéter').selectOption({ label: 'Chaque semaine' });
	await page.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page).not.toHaveURL(/\/ajouter/);
}

test.describe.serial('recurrences', () => {
	let gil: Page;
	let hana: Page;

	test('repeating today records one operation; a future date only schedules', async ({
		browser
	}) => {
		gil = await newPage(browser);
		hana = await newPage(browser);
		await enrol(gil, gilName);
		await enrol(hana, hanaName);
		await createAccount(gil, 'Perso G', { balance: '1000' });
		await createAccount(gil, 'Commun G', { shareWith: hanaName });

		await addRepeated(gil, '10', 'Abonnement', { account: 'Perso G' });
		await expect(gil.getByRole('link', { name: /Abonnement/ })).toHaveCount(1);

		await addRepeated(gil, '500', 'Loyer', { account: 'Perso G', date: inDays(3) });
		await expect(gil).toHaveURL(/\/recurrences$/);
		await expect(gil.getByRole('link', { name: /Loyer/ })).toContainText('prochaine le');
		await gil.goto('/');
		await expect(gil.getByRole('link', { name: /Loyer/ })).toHaveCount(0);
	});

	test('missed due dates are caught up once, and a deleted operation stays deleted', async () => {
		// Move the schedule three weeks back, as if the app had been down since.
		const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
		await sql`update recurrences set start_on = ${shift(-21)}, next_on = ${shift(-14)}, next_index = 1
			where note = 'Abonnement' and created_by in (select id from users where display_name = ${gilName})`;
		await sql.end();
		// Saving any recurrence runs the generation.
		await addRepeated(gil, '1', 'Déclencheur', { account: 'Perso G' });
		// The one typed at the start, plus two weeks ago, one week ago and today.
		await expect(gil.getByRole('link', { name: /Abonnement/ })).toHaveCount(4);

		await gil
			.getByRole('link', { name: /Abonnement/ })
			.first()
			.click();
		await gil.getByRole('button', { name: 'Supprimer l’opération' }).click();
		await addRepeated(gil, '1', 'Déclencheur bis', { account: 'Perso G' });
		await expect(gil.getByRole('link', { name: /Abonnement/ })).toHaveCount(3);
	});

	test('a recurrence can be edited and stopped', async () => {
		await gil.goto('/recurrences');
		await gil.getByRole('link', { name: /Loyer/ }).click();
		await gil.getByLabel('Montant').fill('520');
		await gil.getByLabel('Prochaine échéance').fill(shift(-1));
		await gil.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(gil.getByRole('alert')).toContainText('dans le passé');
		await gil.reload();
		await gil.getByLabel('Montant').fill('520');
		await gil.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(gil.getByRole('link', { name: /Loyer/ })).toContainText('520,00');

		await gil.getByRole('link', { name: /Loyer/ }).click();
		await gil.getByRole('button', { name: 'Arrêter la récurrence' }).click();
		await expect(gil).toHaveURL(/\/recurrences$/);
		await expect(gil.getByRole('link', { name: /Loyer/ })).toHaveCount(0);
	});

	test('rights follow the accounts, as for operations', async () => {
		await addRepeated(gil, '50', 'Versement', {
			account: 'Perso G',
			to: 'Commun G',
			date: inDays(5)
		});
		await hana.goto('/recurrences');
		await expect(hana.getByRole('link', { name: /Abonnement/ })).toHaveCount(0);
		await hana.getByRole('link', { name: /Versement/ }).click();
		await expect(hana.getByText('Seul un membre des deux comptes')).toBeVisible();
		await expect(hana.getByRole('button')).not.toContainText(['Arrêter la récurrence']);
		const path = new URL(hana.url()).pathname;
		const removal = await hana.request.post(`${path}?/delete`, {
			form: {},
			headers: { origin: ORIGIN, accept: 'application/json' }
		});
		expect(await removal.json()).toMatchObject({ type: 'failure', status: 403 });

		// Archiving an account suspends it.
		await gil.goto('/comptes');
		await gil.getByRole('link', { name: /Perso G/ }).click();
		await gil.getByRole('button', { name: 'Archiver le compte' }).click();
		await gil.goto('/recurrences');
		await expect(gil.getByRole('link', { name: /Versement/ })).toContainText('suspendue');
	});
});
