<script lang="ts">
	let { name, size = 22 }: { name: string; size?: number } = $props();
</script>

<svg
	class="ico"
	style:width="{size}px"
	style:height="{size}px"
	aria-hidden="true"
	focusable="false"
>
	<use href="/icons.svg#{name}" />
</svg>

<style>
	.ico {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.75;
		stroke-linecap: round;
		stroke-linejoin: round;
		flex: none;
	}
</style>
