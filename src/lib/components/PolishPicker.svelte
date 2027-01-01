<script lang="ts">
  import { untrack } from 'svelte';

  interface Props {
    options: { id: number; name: string; brand: string }[];
    selected: { id: number; name: string; brand: string }[];
  }

  let { options, selected }: Props = $props();
  let values = $state(untrack(() => [...selected]));
  let previousSelected = untrack(() => [...selected]);
  let query = $state('');
  let open = $state(false);
  let activeIndex = $state(-1);

  const candidates = $derived(options.filter((option) =>
    !values.some((value) => value.id === option.id)
    && (!query.trim()
      || `${option.name} ${option.brand}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  ));

  $effect(() => {
    const nextSelected = [...selected];
    if (nextSelected.length !== previousSelected.length
      || nextSelected.some((value, index) => value.id !== previousSelected[index]?.id)) {
      previousSelected = nextSelected;
      values = nextSelected;
    }
  });

  function choose(option: { id: number; name: string; brand: string }) {
    if (!values.some((value) => value.id === option.id)) values = [...values, option];
    query = '';
    activeIndex = -1;
    open = true;
  }

  function remove(index: number) {
    values = values.filter((_, position) => position !== index);
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      open = false;
      activeIndex = -1;
    } else if (event.key === 'ArrowDown' && candidates.length) {
      event.preventDefault();
      open = true;
      activeIndex = (activeIndex + 1) % candidates.length;
    } else if (event.key === 'ArrowUp' && candidates.length) {
      event.preventDefault();
      open = true;
      activeIndex = activeIndex <= 0 ? candidates.length - 1 : activeIndex - 1;
    } else if ((event.key === 'Enter' || event.key === 'Tab') && open && candidates.length) {
      if (event.key === 'Enter') event.preventDefault();
      choose(candidates[activeIndex < 0 ? 0 : activeIndex]);
    } else if (event.key === 'Backspace' && !query && values.length) {
      remove(values.length - 1);
    }
  }
</script>

<div class="tag-picker" data-category="polishes">
  {#each values as value, index}
    <input type="hidden" name="polishId" value={value.id} />
    <span class="chip tag-choice">
      {value.brand} — {value.name}
      <button class="tag-remove" type="button" aria-label={`Remove ${value.name}`} onclick={() => remove(index)}>×</button>
    </span>
  {/each}
  <input
    class="tag-typeahead"
    type="text"
    value={query}
    placeholder="Type to add polishes…"
    aria-label="Add polishes"
    autocomplete="off"
    role="combobox"
    aria-autocomplete="list"
    aria-expanded={open && candidates.length > 0}
    aria-controls="polish-options"
    aria-activedescendant={activeIndex >= 0 ? `polish-option-${activeIndex}` : undefined}
    onfocus={() => open = true}
    onblur={() => { open = false; activeIndex = -1; }}
    oninput={(event) => {
      query = event.currentTarget.value;
      activeIndex = -1;
      open = true;
    }}
    onkeydown={handleKeydown}
  />
  {#if open && candidates.length}
    <div id="polish-options" class="tag-options" role="listbox" tabindex="-1">
      {#each candidates as option, index}
        <button
          id={`polish-option-${index}`}
          class={activeIndex === index ? 'tag-option active' : 'tag-option'}
          type="button"
          tabindex="-1"
          role="option"
          aria-selected={false}
          onmousedown={(event) => event.preventDefault()}
          onclick={() => choose(option)}
        >
          {option.brand} — {option.name}
        </button>
      {/each}
    </div>
  {/if}
</div>
