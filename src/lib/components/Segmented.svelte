<script lang="ts">
	type Option = { value: string; label: string };
	type Props = {
		options: readonly Option[];
		value: string;
		/** Accessible name of the group. */
		label: string;
		/** When set, a hidden input submits the value with the enclosing form. */
		name?: string;
		onchange?: (value: string) => void;
	};
	let { options, value = $bindable(), label, name, onchange }: Props = $props();
</script>

<div class="seg" role="group" aria-label={label}>
	{#each options as o (o.value)}
		<button
			type="button"
			aria-pressed={value === o.value}
			onclick={() => {
				value = o.value;
				onchange?.(o.value);
			}}
		>
			{o.label}
		</button>
	{/each}
	{#if name}<input type="hidden" {name} {value} />{/if}
</div>

<style>
	.seg {
		display: inline-flex;
		flex-wrap: wrap;
		background: var(--surface-2);
		border-radius: var(--r-pill);
		padding: 3px;
	}
	button {
		min-height: 40px;
		padding: 0 clamp(8px, 2.6vw, 16px);
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--text-2);
		font: var(--fw-medium) 0.92rem var(--font-ui);
		cursor: pointer;
	}
	button[aria-pressed='true'] {
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow-1);
	}
</style>
