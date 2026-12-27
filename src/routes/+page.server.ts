import { listDebts } from '#lib/server/accounts/shares.js';
import { listAccounts, listTransactions } from '#lib/server/accounts/service.js';

export const load = async ({ locals, url }) => {
	const userId = locals.user!.id;
	const accounts = await listAccounts(userId);
	const wanted = url.searchParams.get('compte');
	const selected = accounts.find((a) => a.id === wanted) ?? accounts[0] ?? null;
	return {
		accounts,
		debts: await listDebts(userId),
		selectedId: selected?.id ?? null,
		netWorth: accounts.reduce((sum, a) => sum + a.balance, 0),
		transactions: selected ? ((await listTransactions(userId, selected.id)) ?? []) : []
	};
};
