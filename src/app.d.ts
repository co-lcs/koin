import type { SessionUser } from '#lib/server/auth/session.js';

declare global {
	namespace App {
		interface Locals {
			user: SessionUser | null;
			session: { id: string } | null;
			/** Password accepted, second factor still to be provided. */
			pending: { id: string; userId: string } | null;
		}
	}
}

export {};
