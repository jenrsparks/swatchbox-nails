<script lang="ts">
	import {
		Combobox,
		Portal,
		useListCollection,
		type ComboboxRootProps,
	} from "@skeletonlabs/skeleton-svelte";
	import XIcon from "@lucide/svelte/icons/x";

	export type ComboboxItem = { label: string; value: string };

	interface Props {
		items?: ComboboxItem[];
		value?: string[]; // bindable
		placeholder?: string;
		label?: string;
		emptyMessage?: string;
		disabled?: boolean;
		/** If set, renders hidden inputs so the selection submits with a <form> */
		name?: string;
		onValueChange?: (value: string[]) => void;
	}

	let {
		items = [],
		value = $bindable<string[]>([]),
		placeholder = "Search...",
		label = "Select items",
		emptyMessage = "No results found.",
		disabled = false,
		name,
		onValueChange,
	}: Props = $props();

	let query = $state("");

	// Client-side filter — swap for server-side filtering if your list is large
	const filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return items;
		return items.filter(
			(item) =>
				item.label.toLowerCase().includes(q) ||
				item.value.toLowerCase().includes(q),
		);
	});

	const collection = $derived(
		useListCollection({
			items: filtered,
			itemToString: (item) => item.label,
			itemToValue: (item) => item.value,
		}),
	);

	const onInputValueChange: ComboboxRootProps["onInputValueChange"] = (event) => {
		query = event.inputValue ?? "";
	};

	const onOpenChange = () => {
		query = "";
	};

	const handleValueChange: ComboboxRootProps["onValueChange"] = (event) => {
		value = event.value as string[];
		query = ""; // multiple mode uses "clear" selection behavior
		onValueChange?.(value);
	};

	function remove(valueToRemove: string) {
		value = value.filter((v) => v !== valueToRemove);
		onValueChange?.(value);
	}

	function labelFor(v: string) {
		return items.find((i) => i.value === v)?.label ?? v;
	}
</script>

<div class="grid w-full gap-2">
	<Combobox
		{placeholder}
		{collection}
		{value}
		{disabled}
		multiple
		{onOpenChange}
		{onInputValueChange}
		onValueChange={handleValueChange}
	>
		<Combobox.Label>{label}</Combobox.Label>
		<Combobox.Control>
			<Combobox.Input />
			<Combobox.Trigger />
		</Combobox.Control>
		<Portal>
			<Combobox.Positioner>
				<Combobox.Content class="z-50">
					{#if filtered.length === 0}
					<div class="px-3 py-2 text-sm opacity-60">{emptyMessage}</div>
					{:else}
					{#each filtered as item (item.value)}
					<Combobox.Item {item}>
						<Combobox.ItemText>{item.label}</Combobox.ItemText>
						<Combobox.ItemIndicator />
					</Combobox.Item>
					{/each}
					{/if}
				</Combobox.Content>
			</Combobox.Positioner>
		</Portal>
	</Combobox>

	{#if value.length > 0}
		<div class="flex flex-wrap gap-2">
			{#each value as selected (selected)}
				<button
					type="button"
					class="chip preset-filled"
					onclick={() => remove(selected)}
					aria-label={`Remove ${labelFor(selected)}`}
				>
					<span>{labelFor(selected)}</span>
					<XIcon size={14} />
				</button>
			{/each}
		</div>
	{/if}

	{#if name}
		{#each value as selected (selected)}
			<input type="hidden" {name} value={selected} />
		{/each}
	{/if}
</div>
