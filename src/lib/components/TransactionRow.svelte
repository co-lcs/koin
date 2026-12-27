<script lang="ts">
	import Amount from './Amount.svelte';

	type Props = {
		href: string;
		kind: 'expense' | 'income' | 'transfer' | 'settlement';
		signed: number;
		occurredOn: string;
		note: string | null;
		otherAccountName: string | null;
		counterpartyName?: string | null;
		categoryLabel?: string | null;
		tags?: string[];
		/** Shown only on shared accounts. */
		authorName?: string | null;
		incoming?: boolean;
	};
	let {
		href,
		kind,
		signed,
		occurredOn,
		note,
		otherAccountName,
		counterpartyName,
		categoryLabel,
		tags = [],
		authorName,
		incoming
	}: Props = $props();

	const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
	const label = $derived(
		note ??
			// A transfer keeps saying where the money went.
			(kind === 'transfer' ? null : categoryLabel) ??
			(kind === 'settlement'
				? `Remboursement à ${counterpartyName}`
				: kind === 'transfer'
					? incoming
						? `Virement depuis ${otherAccountName}`
						: `Virement vers ${otherAccountName}`
					: kind === 'income'
						? 'Revenu'
						: 'Dépense')
	);
	const sub = $derived(
		[
			dateFmt.format(new Date(`${occurredOn}T12:00:00`)),
			// Already the title of an expense or income without a note.
			note || kind === 'transfer' ? categoryLabel : null,
			authorName,
			...tags.map((tag) => `#${tag}`)
		]
			.filter(Boolean)
			.join(' · ')
	);
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass a resolved path -->
<a class="row" {href}>
	<span class="txt">
		<span class="label">{label}</span>
		<span class="sub">{sub}</span>
	</span>
	<Amount value={signed} size="m" signed tone={signed > 0 ? 'pos' : 'neutral'} />
</a>

<style>
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
		min-height: 60px;
		padding: 8px 0;
		border-top: 1px solid var(--line);
		color: var(--text);
		text-decoration: none;
	}
	.txt {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.label {
		font-size: var(--fs-row);
		font-weight: var(--fw-medium);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sub {
		font-size: var(--fs-caption);
		color: var(--text-3);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
