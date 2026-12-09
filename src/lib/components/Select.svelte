<script lang="ts">
	import type { HTMLSelectAttributes } from 'svelte/elements';

	type Props = Omit<HTMLSelectAttributes, 'value'> & {
		label: string;
		value?: string;
		options: readonly { value: string; label: string }[];
		error?: string;
	};
	let { label, value = $bindable(''), options, error, ...rest }: Props = $props();
	const id = $props.id();
</script>

<div class="field" class:invalid={!!error}>
	<label for={id}>{label}</label>
	<select
		{id}
		bind:value
		aria-invalid={error ? true : undefined}
		aria-describedby={error ? `${id}-err` : undefined}
		{...rest}
	>
		{#each options as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
	</select>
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
	select {
		width: 100%;
		min-height: 52px;
		padding: 0 14px;
		border-radius: var(--r-m);
		border: 1.5px solid var(--line-strong);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}
	select:focus-visible {
		outline: var(--focus-ring);
		outline-offset: 1px;
		border-color: var(--accent);
	}
	.invalid select {
		border-color: var(--warn);
	}
	.err {
		margin: 6px 0 0;
		font-size: var(--fs-label);
		color: var(--warn);
		font-weight: var(--fw-semi);
	}
</style>
