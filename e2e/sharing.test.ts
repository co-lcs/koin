import { expect, test, type Page } from '@playwright/test';
import { createAccount, enrol, newPage, openAdd, ORIGIN, run, typeAmount } from './helpers';

const aliceName = `Lea${run}`;
const bobName = `Max${run}`;
const carolName = `Zoe${run}`;

test.describe.serial('shared expenses', () => {
	let alice: Page;
	let bob: Page;
	let carol: Page;
	let accountPath = '';

	async function openFoyer(page: Page) {
		await page.goto('/comptes');
		await page.getByRole('link', { name: /Foyer/ }).click();
		await expect(page.getByRole('heading', { name: 'Foyer' })).toBeVisible();
	}

	test('an equal split makes the other member owe half', async ({ browser }) => {
		alice = await newPage(browser);
		bob = await newPage(browser);
		carol = await newPage(browser);
		await enrol(alice, aliceName);
		await enrol(bob, bobName);
		await enrol(carol, carolName);
		await createAccount(alice, 'Foyer', { shareWith: bobName });

		await openAdd(alice);
		await typeAmount(alice, '100');
		await alice.locator('select[name="accountId"]').selectOption({ label: 'Foyer' });
		await expect(alice.getByLabel('Payé par')).toHaveValue(/.+/);
		await alice.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(alice).toHaveURL(/\/\?compte=/);

		await openFoyer(alice);
		accountPath = new URL(alice.url()).pathname;
		await expect(
			alice.getByText(new RegExp(`${bobName} doit 50,00.€ à ${aliceName}`))
		).toBeVisible();
		// Bob sees the same debt.
		await bob.goto(accountPath);
		await expect(bob.getByText(new RegExp(`${bobName} doit 50,00.€ à ${aliceName}`))).toBeVisible();
	});

	test('percentages split unevenly, and the debt adds up', async () => {
		await openAdd(bob);
		await typeAmount(bob, '10');
		await bob.locator('select[name="accountId"]').selectOption({ label: 'Foyer' });
		await bob.getByLabel('Répartition').selectOption({ label: 'En pourcentages' });
		await bob.getByLabel(`Part de ${aliceName} (%)`).fill('70');
		await bob.getByLabel(`Part de ${bobName} (%)`).fill('30');
		await bob.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(bob).toHaveURL(/\/\?compte=/);
		// Bob paid 10 and owes 3; Alice paid 100 and owes 57: Bob owes 50 - 7 = 43.
		await bob.goto(accountPath);
		await expect(bob.getByText(new RegExp(`${bobName} doit 43,00.€ à ${aliceName}`))).toBeVisible();
	});

	test('wrong totals are refused', async () => {
		await openAdd(bob);
		await typeAmount(bob, '10');
		await bob.locator('select[name="accountId"]').selectOption({ label: 'Foyer' });
		await bob.getByLabel('Répartition').selectOption({ label: 'En pourcentages' });
		await bob.getByLabel(`Part de ${aliceName} (%)`).fill('70');
		await bob.getByLabel(`Part de ${bobName} (%)`).fill('20');
		await bob.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(bob.getByText('Les pourcentages doivent faire 100 %.')).toBeVisible();
	});

	test('marking it paid back clears the debt, and it can be undone', async () => {
		await alice.goto(accountPath);
		await alice.getByRole('button', { name: 'Marquer remboursé' }).click();
		await expect(alice.getByText('Tout est réglé.')).toBeVisible();
		await expect(alice.getByRole('heading', { name: 'Remboursements' })).toBeVisible();
		await alice.getByRole('button', { name: 'Annuler' }).click();
		await expect(alice.getByText(new RegExp(`${bobName} doit 43,00`))).toBeVisible();
	});

	test('a split cannot involve someone outside the account, nor a stranger see it', async () => {
		const id = new URL(ORIGIN + accountPath).pathname.split('/').pop()!;
		const forged = await alice.request.post('/ajouter', {
			form: {
				kind: 'expense',
				accountId: id,
				amount: '10',
				occurredOn: '2026-12-09',
				splitMode: 'equal',
				paidBy: '00000000-0000-4000-8000-000000000000',
				with: '00000000-0000-4000-8000-000000000000'
			},
			headers: { origin: ORIGIN }
		});
		expect(forged.status()).toBe(400);

		const res = await carol.goto(accountPath);
		expect(res?.status()).toBe(404);
		const settle = await carol.request.post(`${accountPath}?/settle`, {
			form: {
				fromUserId: '00000000-0000-4000-8000-000000000001',
				toUserId: '00000000-0000-4000-8000-000000000002',
				amount: '5',
				occurredOn: '2026-12-09'
			},
			headers: { origin: ORIGIN }
		});
		expect(settle.status()).toBe(400);
	});
});
