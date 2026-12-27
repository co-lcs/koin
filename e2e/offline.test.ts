import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createAccount, enrol, newPage, openAdd, run, typeAmount } from './helpers';

// Unique display name: the test database may hold users from earlier runs.
const name = `Lina${run}`;

/** Waits until the service worker is active and controls this page. */
async function controlled(page: Page) {
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
		if (!navigator.serviceWorker.controller)
			await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r));
	});
}

/** URLs of the pages kept on the device. */
const cachedPages = (page: Page) =>
	page.evaluate(async () => {
		if (!(await caches.has('koin-pages'))) return [] as string[];
		const cache = await caches.open('koin-pages');
		return (await cache.keys()).map((r) => new URL(r.url).pathname);
	});

const status = (page: Page) =>
	page.getByRole('status').filter({ hasText: /À jour|attente|Hors ligne/ });

async function goOffline(context: BrowserContext, page: Page) {
	await context.setOffline(true);
	await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
}

async function goOnline(context: BrowserContext, page: Page) {
	await context.setOffline(false);
	await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
}

test.describe('installable app (signed out)', () => {
	test('manifest, icons and service worker are public and valid', async ({ request }) => {
		const res = await request.get('/manifest.webmanifest');
		expect(res.status()).toBe(200);
		const manifest = await res.json();
		expect(manifest).toMatchObject({
			name: 'Koin',
			lang: 'fr',
			display: 'standalone',
			start_url: '/',
			scope: '/'
		});
		const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
		expect(sizes).toContain('192x192');
		expect(sizes).toContain('512x512');
		expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
		for (const icon of manifest.icons) {
			const png = await request.get(icon.src);
			expect(png.status()).toBe(200);
			expect(png.headers()['content-type']).toContain('image/png');
		}
		const worker = await request.get('/service-worker.js');
		expect(worker.status()).toBe(200);
		expect(worker.headers()['content-type']).toContain('javascript');
	});
});

test.describe.serial('offline use', () => {
	let context: BrowserContext;
	let page: Page;
	let accountId = '';

	test('set-up: sign in, open the main pages once while online', async ({ browser }) => {
		page = await newPage(browser);
		context = page.context();
		await enrol(page, name);
		await createAccount(page, 'Courant L', { balance: '500' });

		await page.goto('/');
		await controlled(page);
		for (const path of ['/', '/ajouter', '/comptes', '/enveloppes']) {
			await page.goto(path);
			await page.waitForLoadState('networkidle');
		}
		// Pages that must never be kept on the device are visited too.
		await page.goto('/account');
		await page.request.get('/export');
		await page.goto('/ajouter');
		await page.waitForLoadState('networkidle');
		accountId = await page.locator('select[name="accountId"]').inputValue();
		await expect(status(page)).toHaveText('À jour');

		const kept = await cachedPages(page);
		expect(kept).toEqual(expect.arrayContaining(['/', '/ajouter', '/comptes', '/enveloppes']));
		for (const path of kept) expect(['/', '/ajouter', '/comptes', '/enveloppes']).toContain(path);
	});

	test('the add page and the home page open without a network', async () => {
		await goOffline(context, page);
		await page.goto('/ajouter');
		await expect(page.getByRole('heading', { name: 'Ajouter' })).toBeVisible();
		// The page is interactive offline: its scripts come from the device.
		await expect(page.locator('input[name="id"]')).toBeAttached();
		await expect(status(page)).toContainText('Hors ligne');

		await page.goto('/');
		await expect(page.getByText('Patrimoine')).toBeVisible();
	});

	test('an operation added offline waits, then is sent once when the network is back', async () => {
		await openAdd(page);
		await typeAmount(page, '12,5');
		await page.getByLabel('Note (facultatif)').fill('Café hors ligne');
		await page.getByRole('button', { name: 'Enregistrer' }).click();

		await expect(page.getByText('Enregistré hors ligne')).toBeVisible();
		await expect(status(page)).toHaveText('Hors ligne · 1 en attente');
		const waiting = page.getByRole('region', { name: 'En attente d’envoi' });
		await expect(waiting).toContainText('Café hors ligne');
		await expect(waiting).toContainText('12,50');
		// The form is ready for the next entry.
		await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();

		await goOnline(context, page);
		await expect(status(page)).toHaveText('À jour', { timeout: 20_000 });
		await expect(page.getByRole('region', { name: 'En attente d’envoi' })).toHaveCount(0);

		// Triggers that arrive again create nothing more.
		await page.evaluate(() => {
			dispatchEvent(new Event('online'));
			document.dispatchEvent(new Event('visibilitychange'));
		});
		await page.goto('/');
		await expect(page.getByRole('link', { name: /Café hors ligne/ })).toHaveCount(1);
		await expect(page.locator('.amt--hero')).toContainText('487,50');
	});

	test('a refused operation is listed; another user’s queue is neither shown nor sent', async () => {
		await openAdd(page);
		// The signed-in user's id, as the page itself receives it.
		const data = await (await page.request.get('/__data.json')).text();
		const userId = data.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)![0];

		await page.evaluate(
			async ({ accountId, userId }) => {
				const db = await new Promise<IDBDatabase>((resolve, reject) => {
					const open = indexedDB.open('koin-offline', 1);
					open.onsuccess = () => resolve(open.result);
					open.onerror = () => reject(open.error);
				});
				const put = (owner: string, amount: string, note: string) =>
					new Promise((resolve, reject) => {
						const id = crypto.randomUUID();
						const request = db
							.transaction('outbox', 'readwrite')
							.objectStore('outbox')
							.put({
								id,
								userId: owner,
								createdAt: Date.now(),
								state: 'pending',
								fields: [
									['id', id],
									['kind', 'expense'],
									['amount', amount],
									['accountId', accountId],
									['note', note],
									['occurredOn', '2026-01-15']
								]
							});
						request.onsuccess = () => resolve(null);
						request.onerror = () => reject(request.error);
					});
				await put(userId, '0', 'Refusée par le serveur');
				await put('someone-else', '5,55', 'Intrus');
				db.close();
				dispatchEvent(new Event('online'));
			},
			{ accountId, userId }
		);
		const waiting = page.getByRole('region', { name: 'En attente d’envoi' });
		await expect(waiting).toContainText('Refusée : Le montant doit être supérieur à zéro.');
		await expect(status(page)).toHaveText('À jour');
		await expect(waiting).not.toContainText('Intrus');
		await waiting.getByRole('button', { name: 'Retirer' }).click();
		await expect(page.getByRole('region', { name: 'En attente d’envoi' })).toHaveCount(0);

		// The other user's operation is still waiting on the device, and was not created as this user.
		const left = await page.evaluate(
			async () =>
				new Promise<number>((resolve) => {
					const open = indexedDB.open('koin-offline', 1);
					open.onsuccess = () => {
						const all = open.result.transaction('outbox').objectStore('outbox').getAll();
						all.onsuccess = () => resolve(all.result.length);
					};
				})
		);
		expect(left).toBe(1);
		await page.goto('/');
		await expect(page.getByText('Intrus')).toHaveCount(0);
	});

	test('signing out empties the pages kept on the device', async () => {
		await page.goto('/account');
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Déconnexion' }).click();
		await expect(page).toHaveURL(/\/login/);
		expect(await cachedPages(page)).toEqual([]);

		// Nothing of the previous session is served offline.
		await goOffline(context, page);
		await page.goto('/');
		await expect(page.getByRole('heading', { name: 'Tu es hors ligne' })).toBeVisible();
		await expect(page.getByText('Courant L')).toHaveCount(0);
		await goOnline(context, page);
	});
});
