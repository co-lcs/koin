import { expect, it } from 'vitest';
import { isActive } from './nav.js';

it('matches the home entry only on the root', () => {
	expect(isActive('/', '/')).toBe(true);
	expect(isActive('/', '/comptes')).toBe(false);
});
it('matches sub-paths but not look-alike prefixes', () => {
	expect(isActive('/comptes', '/comptes/abc')).toBe(true);
	expect(isActive('/comptes', '/comptes-x')).toBe(false);
});
