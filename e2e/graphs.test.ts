import { expect, test } from '@playwright/test';
import { createAccount, enrol, NBSP, newPage, openAdd, run, typeAmount } from './helpers';

test('the graphs page shows net worth and the month’s spending, only for the user', async ({
	browser
}) => {
	const page = await newPage(browser);
	await enrol(page, `Gra${run}`);
	await createAccount(page, 'Courant', { balance: '1000' });
	await openAdd(page);
	await typeAmount(page, '40');
	await page.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page).toHaveURL(/\/\?compte=/);

	await page.goto('/graphes');
	await expect(page.getByRole('heading', { name: 'Patrimoine sur 12 mois' })).toBeVisible();
	await expect(page.locator('.amt--xl').first()).toHaveText(`960,00${NBSP}€`);
	await expect(page.getByRole('img', { name: /Patrimoine de .* à .*/ })).toBeVisible();
	const bars = page.getByRole('list').filter({ hasText: 'Sans catégorie' });
	await expect(bars).toContainText(`40,00${NBSP}€`);
	await expect(bars).toContainText('100 %');

	await expect(
		page.getByRole('img', { name: /Flux du mois : Solde antérieur .* vers Sans catégorie/ })
	).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Prévu et réel · mois en cours' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Enveloppes sur 12 mois' })).toBeVisible();
	await expect(page.getByText('Aucune enveloppe', { exact: true })).toBeVisible();

	// No navigation into the future, and a past month is empty.
	await expect(page.getByRole('link', { name: 'Mois suivant' })).toHaveCount(0);
	await page.getByRole('link', { name: 'Mois précédent' }).click();
	await expect(page.getByText('Aucune dépense ce mois-ci')).toBeVisible();

	const other = await newPage(browser);
	await enrol(other, `Gro${run}`);
	await other.goto('/graphes');
	await expect(other.getByText('Aucune dépense ce mois-ci')).toBeVisible();
	await expect(other.getByText('Sans catégorie')).toHaveCount(0);
});
