<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import FileUploader from '$lib/components/FileUploader.svelte';

	let { data, form }: PageProps = $props();
	const processing = $derived(data.job?.status === 'pending' || data.job?.status === 'running');

	onMount(() => {
		if (!processing) return;
		const timer = setInterval(() => void invalidateAll(), 1000);
		return () => clearInterval(timer);
	});
</script>

<svelte:head><title>Bulk Import Inventory · SwatchBox</title></svelte:head>

{#if form?.message}
	<p class="banner danger" role="alert">{form.message}</p>
{/if}

<h1>Bulk Import Inventory</h1>

<section class="panel">
	<h2>CSV instructions</h2>
	<p>
		The first row must contain headers. Only the listed headers are accepted.
		Use <code>polish</code> or <code>nail_care</code> in <code>type</code>.
		Separate multiple tags with a pipe (<code>|</code>).
	</p>
	<div class="table-wrap">
		<table>
			<thead><tr><th>Header</th><th>Required</th><th>Accepted values</th></tr></thead>
			<tbody>
				<tr><td><code>name</code></td><td>Yes</td><td>Product name</td></tr>
				<tr><td><code>brand</code></td><td>Yes</td><td>Existing brand name</td></tr>
				<tr><td><code>type</code></td><td>Yes</td><td><code>polish</code> or <code>nail_care</code></td></tr>
				<tr><td><code>nail_care_type</code></td><td>For nail care</td><td>Existing nail-care type name</td></tr>
				<tr><td><code>inventory_id</code></td><td>No</td><td>Unique inventory identifier</td></tr>
				<tr><td><code>product_url</code></td><td>No</td><td>HTTP or HTTPS URL</td></tr>
				<tr><td><code>collection</code></td><td>No</td><td>Existing or new collection name</td></tr>
				<tr><td><code>product_line</code></td><td>No</td><td>Existing or new line name under the row's brand</td></tr>
				<tr><td><code>color</code></td><td>No</td><td>Existing color tags, separated by <code>|</code></td></tr>
				<tr><td><code>magnetic</code></td><td>No</td><td><code>true</code> or <code>false</code>; blank means false</td></tr>
				<tr><td><code>inclusion_types</code></td><td>No</td><td>Existing inclusion choices, separated by <code>|</code></td></tr>
				<tr><td><code>opacity</code></td><td>No</td><td>One existing opacity choice</td></tr>
				<tr><td><code>effects</code></td><td>No</td><td>Existing effect choices, separated by <code>|</code></td></tr>
				<tr><td><code>notes</code></td><td>No</td><td>Shared product notes</td></tr>
			</tbody>
		</table>
	</div>
	<p class="muted">
		Matching brand and product names are skipped with a warning.
		Duplicate inventory IDs are errors. Unknown brands, nail-care types, and tags are errors.
		Unknown collection names are created automatically.
		Unknown product line names are created automatically under the row's brand.
		Polish designation fields must be blank for nail-care products.
	</p>
</section>

<section class="panel">
	<h2>Select CSV</h2>
	{#if data.user.adminMode}
		<FileUploader
			action="?/upload"
			accept=".csv,text/csv"
			name="csv"
			maxFiles={1}
			maxFileSize={25 * 1024 * 1024}
			submitLabel="Start Import"
			message="CSV files must be 25 MB or smaller."
		/>
	{:else}
		<p class="banner warning">Enable Admin Mode to start an inventory import.</p>
	{/if}
</section>

{#if data.job}
	<section class="panel" aria-live="polite">
		<h2>{processing ? 'Processing import' : data.job.status === 'completed' ? 'Import complete' : 'Import failed'}</h2>
		<p class="muted mono">{data.job.filename}</p>

		{#if processing}
			<p><strong>Processing record {Math.min(data.job.current + 1, data.job.total)} of {data.job.total}</strong></p>
			<progress value={data.job.current} max={data.job.total || 1}></progress>
		{/if}

		<div class="inline-form" aria-label="Import counts">
			<span class="chip">Success {data.job.success_count}</span>
			<span class="chip">Warnings {data.job.warning_count}</span>
			<span class="chip">Errors {data.job.error_count}</span>
		</div>

		{#if data.job.log_error}
			<p class="banner danger" role="alert">The batch completed, but the operational log entry could not be written: {data.job.log_error}</p>
		{/if}
		{#if data.job.error_message}
			<p class="banner danger" role="alert">{data.job.error_message}</p>
		{/if}

		{#if data.rows.some((row) => row.status === 'warning' || row.status === 'error')}
			<div class="table-wrap">
				<table>
					<thead><tr><th>CSV row</th><th>Status</th><th>Details</th></tr></thead>
					<tbody>
						{#each data.rows.filter((row) => row.status === 'warning' || row.status === 'error') as row}
							<tr>
								<td class="mono">{row.row_number}</td>
								<td><span class={row.status === 'error' ? 'text-error-500' : 'text-warning-500'}>{row.status}</span></td>
								<td>{row.message}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
{/if}
