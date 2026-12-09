import { describe, expect, it } from 'vitest';
import { checkHealth } from './health.js';

describe('checkHealth', () => {
	it('reports ok when the database answers', async () => {
		expect(await checkHealth(async () => 1)).toEqual({ status: 'ok', db: true });
	});

	it('reports error when the database fails', async () => {
		const failing = async () => {
			throw new Error('connection refused');
		};
		expect(await checkHealth(failing)).toEqual({ status: 'error', db: false });
	});
});
