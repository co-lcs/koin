<script lang="ts">
	import type { Snippet } from 'svelte';
	let { title, children }: { title: string; children?: Snippet } = $props();
</script>

<div class="empty">
	<h2>{title}</h2>
	{@render children?.()}
</div>

<style>
	.empty {
		padding: var(--sp-6) 0;
		display: grid;
		gap: var(--sp-3);
		justify-items: start;
	}
	h2 {
		margin: 0;
		font-size: var(--fs-title);
	}
</style>
