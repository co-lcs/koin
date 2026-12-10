import { expect, test, type Page } from '@playwright/test';
import { createAccount, enrol, newPage, openAdd, run, typeAmount } from './helpers';

const evaName = `Eva${run}`;
const finName = `Fin${run}`;

test.describe.serial('tags', () => {
	let eva: Page;
	let fin: Page;

	test('typed and suggested tags are saved, shown and editable', async ({ browser }) => {
		eva = await newPage(browser);
		fin = await newPage(browser);
		await enrol(eva, evaName);
		await enrol(fin, finName);
		await createAccount(eva, 'Perso E');
		await createAccount(eva, 'Commun E', { shareWith: finName });

		await openAdd(eva);
		await eva.locator('select[name="accountId"]').selectOption({ label: 'Commun E' });
		await typeAmount(eva, '10');
		const field = eva.getByLabel('Tags (facultatif)');
		await field.fill('Vacances');
		await field.press('Enter');
		// Enter added a tag without sending the form; digits typed here do not reach the keypad.
		await expect(eva).toHaveURL(/\/ajouter$/);
		await field.pressSequentially('ski 2027,');
		await expect(eva.getByRole('button', { name: 'Retirer le tag ski 2027' })).toBeVisible();
		// Left in the field, still saved.
		await field.fill('cadeau');
		await eva.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(eva).toHaveURL(/\/\?compte=/);
		await expect(eva.getByText('#vacances · #ski 2027 · #cadeau')).toBeVisible();

		await eva.getByRole('link', { name: /#vacances/ }).click();
		await eva.getByRole('button', { name: 'Retirer le tag cadeau' }).click();
		await eva.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(eva).toHaveURL(/\/\?compte=/);
		await expect(eva.getByText('#cadeau')).toHaveCount(0);

		await openAdd(eva);
		await typeAmount(eva, '5');
		await eva.locator('select[name="accountId"]').selectOption({ label: 'Perso E' });
		await eva.getByLabel('Tags (facultatif)').fill('secret');
		await eva.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(eva).toHaveURL(/\/\?compte=/);
	});

	test('suggestions come only from accounts the user belongs to', async () => {
		await openAdd(fin);
		const suggestions = fin.getByRole('list', { name: 'Suggestions de tags' });
		await expect(suggestions.getByRole('button')).toHaveText(['ski 2027', 'vacances']);
		await suggestions.getByRole('button', { name: 'vacances' }).click();
		await expect(fin.getByRole('button', { name: 'Retirer le tag vacances' })).toBeVisible();
		await expect(fin.getByText('secret')).toHaveCount(0);
	});
});
