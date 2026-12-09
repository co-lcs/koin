<script lang="ts">
	import { onMount } from 'svelte';

	/** Number of transactions waiting to be sent (offline queue, increment 7). */
	let { pending = 0 }: { pending?: number } = $props();
	let online = $state(true);

	onMount(() => {
		online = navigator.onLine;
		const up = () => (online = true);
		const down = () => (online = false);
		addEventListener('online', up);
		addEventListener('offline', down);
		return () => {
			removeEventListener('online', up);
			removeEventListener('offline', down);
		};
	});

	const status = $derived(!online ? 'offline' : pending > 0 ? 'pending' : 'ok');
	const text = $derived(
		status === 'offline' ? 'Hors ligne' : status === 'pending' ? `${pending} en attente` : 'À jour'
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
</style>
