<script lang="ts">
  import { Popover, Portal } from '@skeletonlabs/skeleton-svelte';
  import { untrack } from 'svelte';

  interface Props {
    category: string;
    label: string;
    items: string[];
    selected: string[];
    emptyChoice?: boolean;
    emptySelected?: boolean;
    formId: string;
    onChange: () => void;
  }

  let { category, label, items, selected, emptyChoice = false, emptySelected = false, formId, onChange }: Props = $props();
  let choices = $state(untrack(() => [...selected]));
  let includeEmpty = $state(untrack(() => emptySelected));

  $effect(() => {
    choices = [...selected];
    includeEmpty = emptySelected;
  });

  function toggle(value: string, checked: boolean) {
    choices = checked ? [...choices, value] : choices.filter((choice) => choice !== value);
    onChange();
  }
</script>

{#each choices as value}
  <input type="hidden" name={category} {value} form={formId} />
{/each}
{#if includeEmpty}<input type="hidden" name={`${category}Empty`} value="1" form={formId} />{/if}
<Popover>
  <Popover.Trigger class="btn filter-trigger">
    {label}
    {#if choices.length || includeEmpty}<span class="muted filter-count">{choices.length + Number(includeEmpty)}</span>{/if}
    <span aria-hidden="true">▾</span>
  </Popover.Trigger>
  <Portal>
    <Popover.Positioner class="filter-positioner">
      <Popover.Content class="card filter-options">
        <Popover.Title class="filter-title">{label}</Popover.Title>
        {#each items as value}
          <label>
            <input type="checkbox" checked={choices.includes(value)} onchange={(event) => toggle(value, event.currentTarget.checked)} />
            {category === 'magnetic' && value === 'true' ? 'Yes' : category === 'magnetic' && value === 'false' ? 'No' : category === 'review' && value === 'needed' ? 'Needs review' : value}
          </label>
        {/each}
        {#if !items.length && !emptyChoice}<span class="text-surface-600-400 text-sm">No options yet.</span>{/if}
        {#if emptyChoice}
          <label><input type="checkbox" checked={includeEmpty} onchange={(event) => { includeEmpty = event.currentTarget.checked; onChange(); }} /> None recorded</label>
        {/if}
        <button class="btn quiet filter-clear" type="button" onclick={() => { choices = []; includeEmpty = false; onChange(); }}>Clear</button>
      </Popover.Content>
    </Popover.Positioner>
  </Portal>
</Popover>
