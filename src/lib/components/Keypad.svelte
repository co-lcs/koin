<script lang="ts">
	import { pressKey } from '#lib/keypad.js';
	import Icon from './Icon.svelte';

	let { value = $bindable('') }: { value: string } = $props();
	const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'back'];

	// Physical keyboard on desktop, unless the focus is in a field.
	function onKey(e: KeyboardEvent) {
		const t = e.target as HTMLElement | null;
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		if (t && ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(t.tagName)) return;
		const key = e.key === 'Backspace' ? 'back' : e.key === '.' ? ',' : e.key;
		if (/^\d$/.test(key) || key === ',' || key === 'back') {
			e.preventDefault();
			value = pressKey(value, key);
		}
	}
</script>

<svelte:window onkeydown={onKey} />

<div class="pad" role="group" aria-label="Pavé numérique">
	{#each keys as k (k)}
		<button
			type="button"
			aria-label={k === 'back' ? 'Effacer' : k === ',' ? 'Virgule' : k}
			onclick={() => (value = pressKey(value, k))}
		>
			{#if k === 'back'}<Icon name="g-del" size={26} />{:else}{k}{/if}
		</button>
	{/each}
</div>

<style>
	.pad {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 6px;
	}
	button {
		min-height: 58px;
		padding: 0;
		border: 0;
		border-radius: var(--r-m);
		background: transparent;
		color: var(--text);
		font: 450 1.75rem var(--font-num);
		font-variation-settings: var(--num-settings);
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	button:hover {
		background: var(--surface);
	}
	button:active {
		background: var(--surface-2);
	}
</style>
