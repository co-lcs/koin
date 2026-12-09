<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type Props = Omit<HTMLButtonAttributes, 'children'> & {
		variant?: 'primary' | 'secondary' | 'ghost';
		size?: 'md' | 'sm';
		block?: boolean;
		loading?: boolean;
		/** Renders a link styled as a button. */
		href?: string;
		children: Snippet;
	};
	let {
		variant = 'primary',
		size = 'md',
		block = false,
		loading = false,
		href,
		disabled,
		type = 'button',
		children,
		...rest
	}: Props = $props();
</script>

{#if href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass an already resolved path -->
	<a class="btn {variant} {size}" class:block {href}>{@render children()}</a>
{:else}
	<button
		class="btn {variant} {size}"
		class:block
		{type}
		disabled={disabled || loading}
		aria-busy={loading || undefined}
		{...rest}
	>
		{@render children()}
	</button>
{/if}

<style>
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--sp-2);
		min-height: 52px;
		padding: 0 var(--sp-5);
		border: 0;
		border-radius: var(--r-m);
		font: var(--fw-semi) 1.03rem var(--font-ui);
		text-decoration: none;
		cursor: pointer;
		background: var(--accent);
		color: var(--accent-ink);
		transition: filter var(--dur-1) var(--ease);
	}
	.btn:hover {
		filter: brightness(1.07);
	}
	.secondary {
		background: var(--surface-2);
		color: var(--text);
	}
	.ghost {
		background: transparent;
		color: var(--text);
		box-shadow: inset 0 0 0 1.5px var(--line-strong);
	}
	.sm {
		min-height: var(--hit-sm);
		padding: 0 18px;
		font-size: 0.94rem;
		border-radius: 12px;
	}
	.block {
		width: 100%;
	}
	.btn:disabled {
		background: var(--surface-2);
		color: var(--text-3);
		cursor: not-allowed;
		filter: none;
		box-shadow: none;
	}
</style>
