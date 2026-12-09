<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	type Props = {
		open: boolean;
		title: string;
		onclose?: () => void;
		children: Snippet;
	};
	let { open = $bindable(), title, onclose, children }: Props = $props();
	let dialog: HTMLDialogElement | undefined = $state();
	const titleId = $props.id();

	// The native <dialog> provides the focus trap, Escape and focus return.
	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	});

	function onDialogClose() {
		open = false;
		onclose?.();
	}

	function onBackdrop(e: MouseEvent) {
		if (e.target === dialog) dialog?.close();
	}
</script>

<dialog bind:this={dialog} aria-labelledby={titleId} onclose={onDialogClose} onclick={onBackdrop}>
	<div class="panel">
		<header>
			<h2 id={titleId}>{title}</h2>
			<button type="button" class="x" aria-label="Fermer" onclick={() => dialog?.close()}>
				<Icon name="g-close" />
			</button>
		</header>
		{#if open}{@render children()}{/if}
	</div>
</dialog>

<style>
	dialog {
		border: 0;
		padding: 0;
		background: transparent;
		color: var(--text);
		max-width: none;
		max-height: none;
		width: 100%;
		height: 100%;
		margin: 0;
	}
	dialog:not([open]) {
		display: none;
	}
	dialog::backdrop {
		background: var(--scrim);
	}
	.panel {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		max-height: 92dvh;
		overflow-y: auto;
		background: var(--bg);
		border-radius: 28px 28px 0 0;
		padding: 10px var(--page-pad) 24px;
		box-shadow: var(--shadow-2);
		border-top: 1px solid var(--line);
		animation: sheet-in var(--dur-2) var(--ease);
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
		min-height: var(--hit);
	}
	h2 {
		margin: 0;
		font-size: var(--fs-title);
		line-height: var(--lh-title);
	}
	.x {
		width: var(--hit);
		height: var(--hit);
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--r-m);
		background: transparent;
		color: var(--text);
		cursor: pointer;
	}
	@keyframes sheet-in {
		from {
			transform: translateY(40px);
			opacity: 0;
		}
	}
	@media (min-width: 900px) {
		.panel {
			left: auto;
			top: 0;
			width: 420px;
			max-height: none;
			border-radius: 0;
			border-top: 0;
			border-left: 1px solid var(--line);
		}
	}
</style>
