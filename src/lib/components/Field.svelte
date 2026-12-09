<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'value'> & {
		label: string;
		value?: string;
		error?: string;
		hint?: string;
	};
	let { label, value = $bindable(''), error, hint, ...rest }: Props = $props();
	const id = $props.id();
	const describedBy = $derived(
		[error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined
	);
</script>

<div class="field" class:invalid={!!error}>
	<label for={id}>{label}</label>
	<input
		{id}
		bind:value
		aria-invalid={error ? true : undefined}
		aria-describedby={describedBy}
		{...rest}
	/>
	{#if hint}<p class="hint" id="{id}-hint">{hint}</p>{/if}
	{#if error}<p class="err" id="{id}-err">{error}</p>{/if}
</div>

<style>
	label {
		display: block;
		font-size: var(--fs-label);
		font-weight: var(--fw-semi);
		color: var(--text-2);
		margin-bottom: 6px;
	}
	input {
		width: 100%;
		min-height: 52px;
		padding: 0 14px;
		border-radius: var(--r-m);
		border: 1.5px solid var(--line-strong);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}
	input:focus-visible {
		outline: var(--focus-ring);
		outline-offset: 1px;
		border-color: var(--accent);
	}
	.invalid input {
		border-color: var(--warn);
	}
	.hint,
	.err {
		margin: 6px 0 0;
		font-size: var(--fs-label);
	}
	.hint {
		color: var(--text-2);
	}
	.err {
		color: var(--warn);
		font-weight: var(--fw-semi);
	}
</style>
