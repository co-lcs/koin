<script lang="ts">
	import { MAX_TAG_LENGTH, MAX_TAGS, parseTags } from '#lib/tags.js';

	type Props = { tags: string[]; suggestions: string[] };
	let { tags = $bindable(), suggestions }: Props = $props();
	const id = $props.id();
	let text = $state('');

	const matches = $derived.by(() => {
		const query = text.trim().toLocaleLowerCase('fr');
		return suggestions.filter((s) => !tags.includes(s) && s.includes(query)).slice(0, 8);
	});

	function add(value: string) {
		tags = parseTags([...tags, value]).slice(0, MAX_TAGS);
		text = '';
	}

	function onKey(e: KeyboardEvent) {
		// Enter on an empty field still submits the form.
		if (e.key === 'Enter' && text.trim()) {
			e.preventDefault();
			add(text);
		} else if (e.key === 'Backspace' && !text) tags = tags.slice(0, -1);
	}
</script>

<div class="field">
	<label for={id}>Tags (facultatif)</label>
	{#if tags.length > 0}
		<ul aria-label="Tags choisis">
			{#each tags as tag (tag)}
				<li>
					<input type="hidden" name="tags" value={tag} />
					<button
						type="button"
						class="chip chosen"
						aria-label="Retirer le tag {tag}"
						onclick={() => (tags = tags.filter((t) => t !== tag))}
					>
						{tag} <span aria-hidden="true">×</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	<!-- Named too: text still being typed is submitted with the form. -->
	<input
		{id}
		name="tags"
		class="text"
		bind:value={text}
		onkeydown={onKey}
		oninput={() => text.includes(',') && add(text)}
		maxlength={MAX_TAG_LENGTH + 1}
		autocomplete="off"
		autocapitalize="off"
		enterkeyhint="done"
	/>
	{#if matches.length > 0 && tags.length < MAX_TAGS}
		<ul aria-label="Suggestions de tags">
			{#each matches as tag (tag)}
				<li><button type="button" class="chip" onclick={() => add(tag)}>{tag}</button></li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	label {
		display: block;
		font-size: var(--fs-label);
		font-weight: var(--fw-semi);
		color: var(--text-2);
		margin-bottom: 6px;
	}
	.text {
		width: 100%;
		min-height: 52px;
		padding: 0 14px;
		border-radius: var(--r-m);
		border: 1.5px solid var(--line-strong);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}
	.text:focus-visible {
		outline: var(--focus-ring);
		outline-offset: 1px;
		border-color: var(--accent);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
		list-style: none;
		margin: 0 0 var(--sp-2);
		padding: 0;
	}
	.text + ul {
		margin: var(--sp-2) 0 0;
	}
	.chip {
		min-height: var(--hit);
		padding: 0 14px;
		border-radius: var(--r-pill);
		border: 1.5px solid var(--line);
		background: transparent;
		color: var(--text-2);
		font: var(--fw-medium) 0.92rem var(--font-ui);
		cursor: pointer;
	}
	.chosen {
		background: var(--surface-2);
		border-color: var(--line-strong);
		color: var(--text);
	}
</style>
