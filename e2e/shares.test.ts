import { expect, test, type Page } from '@playwright/test';
import { createAccount, enrol, NBSP, newPage, openAdd, run, typeAmount } from './helpers';

// Unique display names: the test database may hold users from earlier runs.
const sachaName = `Sacha${run}`;
const noorName = `Noor${run}`;
const yanisName = `Yanis${run}`;

async function addExpense(page: Page, keys: string, opts: { solo?: boolean } = {}) {
	await openAdd(page);
	await typeAmount(page, keys);
	if (opts.solo) await page.getByLabel('Répartition').selectOption('solo');
	await page.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page).toHaveURL(/\/\?compte=/);
}

test.describe.serial('shared expenses', () => {
	let alice: Page;
	let bob: Page;
	let carol: Page;

	test('a shared account with a 60/40 split', async ({ browser }) => {
		alice = await newPage(browser);
		bob = await newPage(browser);
		carol = await newPage(browser);
		await enrol(alice, sachaName);
		await enrol(bob, noorName);
		await enrol(carol, yanisName);

		await alice.goto('/comptes/nouveau');
		await alice.waitForLoadState('networkidle');
		await alice.getByLabel('Nom du compte').fill('Commun');
		await alice.getByRole('checkbox', { name: noorName }).check();
		await alice.getByLabel(`${sachaName} (%)`).fill('60');
		await alice.getByLabel(`${noorName} (%)`).fill('50');
		// 60 + 50 is refused before anything is sent.
		await expect(alice.getByRole('button', { name: 'Créer le compte' })).toBeDisabled();
		await alice.getByLabel(`${noorName} (%)`).fill('40');
		await alice.getByRole('button', { name: 'Créer le compte' }).click();
		await expect(alice).toHaveURL(/\/comptes$/);
		await createAccount(carol, 'Perso Yanis');
	});

	test('Alice pays 100 €: Bob owes 40 €, a personal expense changes nothing', async () => {
		await addExpense(alice, '100');
		await expect(alice.getByText(`${noorName} te doit`)).toBeVisible();
		await expect(alice.getByRole('region', { name: 'Qui doit quoi' })).toContainText(
			`40,00${NBSP}€`
		);

		await addExpense(alice, '50', { solo: true });
		await expect(alice.getByRole('region', { name: 'Qui doit quoi' })).toContainText(
			`40,00${NBSP}€`
		);

		await bob.goto('/');
		await expect(bob.getByText(`Tu dois à ${sachaName}`)).toBeVisible();
		await expect(bob.getByRole('region', { name: 'Qui doit quoi' })).toContainText(`40,00${NBSP}€`);
	});

	test('nobody outside the account sees the debt', async () => {
		await carol.goto('/');
		await expect(carol.getByRole('region', { name: 'Qui doit quoi' })).toHaveCount(0);
		await carol.goto('/rembourser');
		await expect(carol.getByText('Tu ne dois rien à personne')).toBeVisible();
	});

	test('Bob pays Alice back: the debt disappears, balances stay separate', async () => {
		await bob.goto('/');
		await bob.getByRole('link', { name: 'Rembourser' }).click();
		await expect(bob.getByLabel('Montant')).toHaveValue('40,00');
		await bob.getByRole('button', { name: 'Enregistrer le remboursement' }).click();
		await expect(bob).toHaveURL(/\/\?compte=/);
		await expect(bob.getByRole('region', { name: 'Qui doit quoi' })).toHaveCount(0);
		await expect(bob.getByRole('link', { name: /Remboursement à/ })).toBeVisible();

		await alice.goto('/');
		await expect(alice.getByRole('region', { name: 'Qui doit quoi' })).toHaveCount(0);
	});

	test('a personal envelope counts only Alice’s share of a shared expense', async () => {
		await alice.goto('/categories/nouvelle');
		await alice.waitForLoadState('networkidle');
		await alice.getByLabel('Nom de la catégorie').fill('Loisirs');
		await alice.getByRole('button', { name: 'Créer la catégorie' }).click();
		await expect(alice).toHaveURL(/\/categories$/);

		await openAdd(alice);
		await typeAmount(alice, '100');
		await alice.getByLabel('Catégorie').selectOption({ label: 'Loisirs' });
		await alice.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(alice).toHaveURL(/\/\?compte=/);

		await alice.goto('/enveloppes');
		await alice.waitForLoadState('networkidle');
		const loisirs = alice.getByRole('listitem').filter({ hasText: 'Loisirs' });
		await loisirs.getByRole('button').click();
		await alice.getByLabel('Alloué (€)').fill('200');
		await alice.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(alice.getByRole('dialog')).toHaveCount(0);
		// 60 € of the 100 € are hers: 140 € left, not 100 €.
		await expect(loisirs).toContainText(`reste 140,00${NBSP}€`);
	});
});
