import { expect, test } from '@playwright/test';
import { createAccount, enrol, newPage, openAdd, run, typeAmount } from './helpers';

test('the CSV export holds the user’s operations and defuses formulas', async ({ browser }) => {
	const page = await newPage(browser);
	await enrol(page, `Csv${run}`);
	await createAccount(page, 'Courant');
	await openAdd(page);
	await typeAmount(page, '12,5');
	await page.getByLabel('Note (facultatif)').fill('=HYPERLINK("x")');
	await page.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page).toHaveURL(/\/\?compte=/);

	const res = await page.request.get('/export/operations.csv');
	expect(res.status()).toBe(200);
	expect(res.headers()['content-type']).toContain('text/csv');
	const text = await res.text();
	expect(text).toContain('Date;Compte;Type;Montant');
	expect(text).toMatch(/;Courant;Dépense;-12,50;;"'=HYPERLINK\(""x""\)";/);

	expect((await page.request.get('/export/operations.csv?du=pas-une-date')).status()).toBe(400);
	const other = await (await newPage(browser)).request.get('/export/operations.csv');
	expect(other.status()).toBe(200); // login redirect followed: no data of ours
	expect(await other.text()).not.toContain('Courant');
});
