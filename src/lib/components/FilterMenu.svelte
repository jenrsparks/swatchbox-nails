<script lang="ts">
  import { Popover, Portal } from '@skeletonlabs/skeleton-svelte';
  import { untrack } from 'svelte';

  interface Props {
    category: string;
    label: string;
    items: string[];
    selected: string[];
    formId: string;
    onChange: () => void;
  }

  let { category, label, items, selected, formId, onChange }: Props = $props();
  let choices = $state(untrack(() => [...selected]));

  $effect(() => {
    choices = [...selected];
  });

  function toggle(value: string, checked: boolean) {
    choices = checked ? [...choices, value] : choices.filter((choice) => choice !== value);
    onChange();
  }
</script>

{#each choices as value}
  <input type="hidden" name={category} {value} form={formId} />
{/each}
<Popover>
  <Popover.Trigger class="btn filter-trigger">
    {label}
    {#if choices.length}<span class="preset-tonal filter-count">{choices.length}</span>{/if}
    <span aria-hidden="true">▾</span>
  </Popover.Trigger>
  <Portal>
    <Popover.Positioner class="filter-positioner">
      <Popover.Content class="card filter-options">
        <Popover.Title class="filter-title">{label}</Popover.Title>
        {#each items as value}
          <label>
            <input type="checkbox" checked={choices.includes(value)} onchange={(event) => toggle(value, event.currentTarget.checked)} />
            {value}
          </label>
        {:else}
          <span class="text-surface-600-400 text-sm">No options yet.</span>
        {/each}
        <button class="btn quiet filter-clear" type="button" onclick={() => { choices = []; onChange(); }}>Clear</button>
      </Popover.Content>
    </Popover.Positioner>
  </Portal>
</Popover>
