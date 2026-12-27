import { createECDH, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import { expect, test, type Page } from '@playwright/test';
import { ORIGIN, createAccount, enrol, newPage, openAdd, run, typeAmount } from './helpers';

// Unique display names: the test database may hold users from earlier runs.
const paulo = `Paulo${run}`;
const romy = `Romy${run}`;
const sven = `Sven${run}`;

/** A stand-in for the browsers' push services: it records what the server sends. */
type Received = {
	path: string;
	headers: Record<string, string | string[] | undefined>;
	size: number;
};
const received: Received[] = [];
let stub: Server;
const PORT = 4555;
const count = (path: string) => received.filter((r) => r.path === path).length;

test.beforeAll(async () => {
	stub = createServer(
		{
			key: readFileSync('node_modules/.cache/koin-push-stub/key.pem'),
			cert: readFileSync('node_modules/.cache/koin-push-stub/cert.pem')
		},
		(req, res) => {
			const chunks: Buffer[] = [];
			req.on('data', (c) => chunks.push(c));
			req.on('end', () => {
				received.push({
					path: req.url!,
					headers: req.headers,
					size: Buffer.concat(chunks).length
				});
				// A subscription that no longer exists answers 410, as the real services do.
				res.writeHead(req.url === '/push/gone' ? 410 : 201).end();
			});
		}
	);
	await new Promise<void>((resolve) => stub.listen(PORT, resolve));
});
test.afterAll(() => new Promise((resolve) => stub.close(resolve)));

/** What a browser would hand over when subscribing, with real keys. */
function subscription(path: string) {
	const ecdh = createECDH('prime256v1');
	ecdh.generateKeys();
	return {
		endpoint: `https://localhost:${PORT}${path}`,
		keys: {
			p256dh: ecdh.getPublicKey().toString('base64url'),
			auth: randomBytes(16).toString('base64url')
		}
	};
}

async function subscribe(page: Page, path: string) {
	return page.request.post('/account/notifications/subscribe', {
		data: { subscription: subscription(path), label: 'Appareil de test' },
		headers: { origin: ORIGIN }
	});
}

test.describe.serial('notifications', () => {
	let a: Page;
	let b: Page;
	let c: Page;

	test('set-up: a shared account, three people subscribed', async ({ browser }) => {
		a = await newPage(browser);
		b = await newPage(browser);
		c = await newPage(browser);
		await enrol(a, paulo);
		await enrol(b, romy);
		await enrol(c, sven);

		await a.goto('/comptes/nouveau');
		await a.waitForLoadState('networkidle');
		await a.getByLabel('Nom du compte').fill('Commun');
		await a.getByRole('checkbox', { name: romy }).check();
		await a.getByLabel(`${paulo} (%)`).fill('50');
		await a.getByLabel(`${romy} (%)`).fill('50');
		await a.getByRole('button', { name: 'Créer le compte' }).click();
		await expect(a).toHaveURL(/\/comptes$/);
		await createAccount(c, 'Perso Sven');

		expect((await subscribe(a, '/push/paulo')).status()).toBe(200);
		expect((await subscribe(b, '/push/romy')).status()).toBe(200);
		expect((await subscribe(c, '/push/sven')).status()).toBe(200);
	});

	test('the server only calls push services: other addresses are refused', async () => {
		for (const endpoint of [
			'https://169.254.169.254/latest',
			'http://localhost:4555/push/x',
			'https://fcm.googleapis.com.evil.example/x'
		]) {
			const res = await a.request.post('/account/notifications/subscribe', {
				data: { subscription: { ...subscription('/x'), endpoint }, label: 'x' },
				headers: { origin: ORIGIN }
			});
			expect(res.status(), endpoint).toBe(400);
		}
		const noOrigin = await a.request.post('/account/notifications/subscribe', {
			data: { subscription: subscription('/x'), label: 'x' }
		});
		expect(noOrigin.status()).toBe(403);
	});

	test('a shared expense alerts the other member, and only them', async () => {
		await openAdd(a);
		await typeAmount(a, '100');
		await a.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(a).toHaveURL(/\/\?compte=/);

		await expect.poll(() => count('/push/romy')).toBe(1);
		const push = received.find((r) => r.path === '/push/romy')!;
		// A standard encrypted Web Push message, signed with our key.
		expect(push.headers['content-encoding']).toBe('aes128gcm');
		expect(String(push.headers.authorization)).toMatch(/^vapid t=.+, k=.+/);
		expect(Number(push.headers.ttl)).toBeGreaterThan(0);
		expect(push.size).toBeGreaterThan(40);
		// The author is not told about their own expense, nor is a stranger.
		await new Promise((r) => setTimeout(r, 500));
		expect(count('/push/paulo')).toBe(0);
		expect(count('/push/sven')).toBe(0);
	});

	test('an envelope over its plan alerts once a month, however many expenses follow', async () => {
		await a.goto('/categories/nouvelle');
		await a.waitForLoadState('networkidle');
		await a.getByLabel('Nom de la catégorie').fill('Sorties');
		await a.getByRole('button', { name: 'Créer la catégorie' }).click();
		await expect(a).toHaveURL(/\/categories$/);

		await a.goto('/enveloppes');
		await a.waitForLoadState('networkidle');
		await a.getByRole('listitem').filter({ hasText: 'Sorties' }).getByRole('button').click();
		await a.getByLabel('Alloué (€)').fill('50');
		await a.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(a.getByRole('dialog')).toHaveCount(0);

		for (const amount of ['30', '40', '10']) {
			await openAdd(a);
			await typeAmount(a, amount);
			await a.getByLabel('Catégorie').selectOption({ label: 'Sorties' });
			await a.getByLabel('Répartition').selectOption('solo');
			await a.getByRole('button', { name: 'Enregistrer' }).click();
			await expect(a).toHaveURL(/\/\?compte=/);
		}
		// 30 is within the plan; 70 and 80 are over it: one alert, not two.
		await expect.poll(() => count('/push/paulo')).toBe(1);
		await new Promise((r) => setTimeout(r, 500));
		expect(count('/push/paulo')).toBe(1);
		// Romy does not share this envelope.
		expect(count('/push/romy')).toBe(1);
	});

	test('a repayment alerts the person repaid', async () => {
		await b.goto('/');
		await b.getByRole('link', { name: 'Rembourser' }).click();
		await b.getByRole('button', { name: 'Enregistrer le remboursement' }).click();
		await expect(b).toHaveURL(/\/\?compte=/);
		await expect.poll(() => count('/push/paulo')).toBe(2);
	});

	test('an alert switched off in the account is not sent', async () => {
		await b.goto('/account');
		await b.waitForLoadState('networkidle');
		await expect(b.getByRole('heading', { name: 'Notifications' })).toBeVisible();
		await b.getByRole('checkbox', { name: /Activité de l’autre membre/ }).uncheck();
		await b.getByRole('button', { name: 'Enregistrer' }).last().click();
		await expect(b.getByText('Préférences enregistrées.')).toBeVisible();

		const before = count('/push/romy');
		await openAdd(a);
		await typeAmount(a, '20');
		await a.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(a).toHaveURL(/\/\?compte=/);
		await new Promise((r) => setTimeout(r, 800));
		expect(count('/push/romy')).toBe(before);
	});

	test('a subscription the push service no longer knows is dropped', async () => {
		expect((await subscribe(c, '/push/gone')).status()).toBe(200);
		await c.goto('/account');
		await c.waitForLoadState('networkidle');
		const devices = c.getByRole('list', { name: 'Appareils notifiés' }).getByRole('listitem');
		await expect(devices).toHaveCount(2);
		await c.getByRole('button', { name: 'Envoyer une notification de test' }).click();
		await expect(c.getByText('Notification envoyée.')).toBeVisible();
		expect(count('/push/gone')).toBe(1);
		await c.reload();
		await expect(devices).toHaveCount(1);
		// A second test within the minute is refused.
		await c.getByRole('button', { name: 'Envoyer une notification de test' }).click();
		await expect(c.getByText('Réessaie dans une minute.')).toBeVisible();
	});

	test('a device can be removed, and another user cannot remove it', async () => {
		await a.goto('/account');
		await a.waitForLoadState('networkidle');
		const id = await a.locator('form[action="?/removeDevice"] input[name="id"]').inputValue();
		const res = await b.request.post('/account?/removeDevice', {
			form: { id },
			headers: { origin: ORIGIN, 'x-sveltekit-action': 'true' }
		});
		expect(await res.text()).toContain('Appareil introuvable.');

		await a.getByRole('button', { name: 'Retirer' }).click();
		await expect(a.getByText('Appareil retiré.')).toBeVisible();
		await expect(a.getByRole('list', { name: 'Appareils notifiés' })).toHaveCount(0);
	});
});
