<script lang="ts">
	import Amount from '../Amount.svelte';

	type Props = {
		/** Name of the chart this table stands for. */
		label: string;
		columns: string[];
		rows: { name: string; values: number[] }[];
	};
	let { label, columns, rows }: Props = $props();
</script>

<!-- Text alternative to the chart: same numbers, readable by a screen reader. -->
<details>
	<summary>Voir les valeurs · {label}</summary>
	<table>
		<thead>
			<tr>
				<th scope="col"><span class="sr">Période</span></th>
				{#each columns as c (c)}<th scope="col">{c}</th>{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as r (r.name)}
				<tr>
					<th scope="row">{r.name}</th>
					{#each r.values as v, i (i)}<td><Amount value={v} size="s" /></td>{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</details>

<style>
	details {
		margin-top: var(--sp-3);
		font-size: var(--fs-label);
		color: var(--text-2);
	}
	summary {
		cursor: pointer;
		min-height: var(--hit-sm);
		display: flex;
		align-items: center;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		text-align: right;
		padding: 6px 4px;
		border-top: 1px solid var(--line);
		font-weight: var(--fw-regular);
	}
	th:first-child {
		text-align: left;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
