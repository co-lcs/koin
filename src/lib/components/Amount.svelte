<script lang="ts">
	import { amountParts } from '#lib/format.js';

	type Props = {
		/** Integer cents. */
		value: number;
		size?: 'hero' | 'xl' | 'l' | 'm' | 's';
		/** Show "+" on positive values. */
		signed?: boolean;
		tone?: 'neutral' | 'pos' | 'warn';
	};
	let { value, size = 'm', signed = false, tone = 'neutral' }: Props = $props();
	const parts = $derived(amountParts(value, { signed }));
</script>

<span class="amt amt--{size}" class:pos={tone === 'pos'} class:warn={tone === 'warn'}>
	{#if parts.sign}<span class="sg">{parts.sign}</span>{/if}{parts.int}<span class="d">
		{parts.dec}
	</span>
</span>

<style>
	.amt {
		font-family: var(--font-num);
		font-weight: var(--fw-num);
		font-variation-settings: var(--num-settings);
		font-variant-numeric: tabular-nums lining-nums;
		font-feature-settings: 'tnum', 'lnum';
		letter-spacing: -0.01em;
		white-space: nowrap;
	}
	.d {
		font-size: 0.55em;
		color: var(--text-2);
		font-weight: 400;
		margin-left: 0.04em;
	}
	.sg {
		margin-right: 0.06em;
	}
	.pos {
		color: var(--accent);
	}
	.warn {
		color: var(--warn);
	}
	.amt--hero {
		font-size: var(--fs-hero);
		line-height: var(--lh-hero);
	}
	.amt--xl {
		font-size: var(--fs-xl);
		line-height: var(--lh-xl);
	}
	.amt--l {
		font-size: var(--fs-l);
		line-height: var(--lh-l);
	}
	.amt--m {
		font-size: var(--fs-m);
		line-height: var(--lh-m);
	}
	.amt--s {
		font-size: 1rem;
	}
</style>
