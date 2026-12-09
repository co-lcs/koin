import { expect, test } from '@playwright/test';

test('anonymous visitors are sent to the login page', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveURL(/\/login$/);
	await expect(page.getByRole('heading', { name: 'Koin' })).toBeVisible();
});

test('responses carry security headers and a CSP', async ({ request }) => {
	const res = await request.get('/login');
	const h = res.headers();
	expect(h['x-frame-options']).toBe('DENY');
	expect(h['x-content-type-options']).toBe('nosniff');
	expect(h['content-security-policy']).toContain("default-src 'none'");
	expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
	expect(h['cache-control']).toBe('no-store');
});

test('healthz is public', async ({ request }) => {
	const res = await request.get('/healthz');
	expect(res.status()).toBe(200);
});
