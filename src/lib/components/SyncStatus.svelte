<script lang="ts">
	import { outbox } from '#lib/offline/state.svelte.js';

	/** Short wording for a crowded header: the dashed dot already says "offline". */
	let { compact = false }: { compact?: boolean } = $props();

	const status = $derived(
		!outbox.online ? 'offline' : outbox.needsLogin ? 'login' : outbox.pending > 0 ? 'pending' : 'ok'
	);
	const text = $derived(
		status === 'offline'
			? outbox.pending > 0
				? compact
					? `${outbox.pending} en attente`
					: `Hors ligne · ${outbox.pending} en attente`
				: 'Hors ligne'
			: status === 'login'
				? 'Reconnexion requise'
				: status === 'pending'
					? `${outbox.pending} en attente`
					: 'À jour'
	);
</script>

<span class="sync {status}" role="status"><i aria-hidden="true"></i>{text}</span>

<style>
	.sync {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-size: var(--fs-label);
		color: var(--text-2);
		min-height: 32px;
		white-space: nowrap;
		padding: 0 12px;
		border: 1px solid var(--line-strong);
		border-radius: var(--r-pill);
	}
	i {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		border: 1.75px solid currentColor;
	}
	.ok i {
		background: currentColor;
	}
	.offline i {
		border-style: dashed;
	}
	.login {
		color: var(--warn);
		border-color: var(--warn);
	}
</style>
