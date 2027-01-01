<script lang="ts">
	import { FileUpload } from "@skeletonlabs/skeleton-svelte";
	import { File as FileIcon } from "@lucide/svelte";

	interface Props {
		/** ID of the record the photos belong to */
		id?: number;
		idName?: string;
		accept?: string;
		/** Defaults to the named action on the route this is rendered on */
		action?: string;
		maxFiles?: number;
		/** In bytes. 25 MB by default; Skeleton takes bytes, not a formatted string. */
		maxFileSize?: number;
		message?: string;
		name?: string;
		submitLabel?: string;
	}

	let {
		id,
		idName,
		accept,
		action,
		maxFiles = 1,
		maxFileSize = 25 * 1024 * 1024, /** = 25 MB */
		message,
		name = 'image',
		submitLabel = 'Upload File',
	}: Props = $props();

	let rejected = $state<string[]>([]);

	// details.files is an array of { file, errors } (Zag FileRejection).
	// errors entries are normally strings, but handle objects defensively.
	function handleReject(details: {
		files?: Array<{ file: File; errors?: unknown[] }>;
	}) {
		rejected = (details.files ?? []).map(({ file, errors }) => {
			const msgs = (errors ?? []).map((e) =>
				typeof e === "string"
					? e
					: ((e as { message?: string })?.message ?? String(e)),
			);
			return `${file.name}: ${msgs.join(", ") || "rejected"}`;
		});
	}
</script>

<form {action} method="POST" enctype="multipart/form-data" class="panel">
	{#if idName && id !== undefined}
		<input type="hidden" name={idName} value={id} />
	{/if}

	<FileUpload
		{name}
		{maxFiles}
		{maxFileSize}
		{accept}
		onFileReject={handleReject}
		onFileAccept={() => (rejected = [])}
	>
		<FileUpload.Label>Upload your files</FileUpload.Label>
		<FileUpload.Dropzone class="upload-dropzone">
			<FileIcon class="size-5" />
			<span>Select file or drag here.</span>
			<FileUpload.Trigger class="btn-sm">Browse</FileUpload.Trigger>
			<FileUpload.HiddenInput />
		</FileUpload.Dropzone>

		<FileUpload.ItemGroup>
			<FileUpload.Context>
				{#snippet children(fileUpload)}
					{#each fileUpload().acceptedFiles as file, i (`${file.name}-${file.size}-${i}`)}
						<FileUpload.Item {file}>
							<FileUpload.ItemName>
								{file.name}
							</FileUpload.ItemName>
							<FileUpload.ItemSizeText>
								{file.size} bytes
							</FileUpload.ItemSizeText>
							<FileUpload.ItemDeleteTrigger />
						</FileUpload.Item>
					{/each}
				{/snippet}
			</FileUpload.Context>
		</FileUpload.ItemGroup>

		<FileUpload.ClearTrigger>Clear Files</FileUpload.ClearTrigger>
	</FileUpload>

	{#if rejected.length}
		<ul class="text-error-500 text-sm list-disc pl-5">
			{#each rejected as msg}
				<li>{msg}</li>
			{/each}
		</ul>
	{/if}

	{#if message}
		<div class="muted italic">{message}</div>
	{/if}

	<footer class="flex justify-end">
		<button class="button btn preset-filled-brand" type="submit">{submitLabel}</button>
	</footer>
</form>
