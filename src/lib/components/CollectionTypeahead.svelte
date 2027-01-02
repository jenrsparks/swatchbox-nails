<script lang="ts">
  import { untrack } from 'svelte';

  interface Props {
    options: { id: number; name: string }[];
    selectedId: number | null;
  }

  let { options, selectedId }: Props = $props();
  let selected = $state(untrack(() => selectedId));
  let query = $state('');
  let open = $state(false);
  let activeIndex = $state(-1);
  const candidates = $derived(options.filter((option) =>
    !query.trim() || option.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  ));
  const selectedName = $derived(selected === null
    ? ''
    : options.find((option) => option.id === selected)?.name ?? '');

  function choose(option: { id: number; name: string }) {
    selected = option.id;
    query = '';
    activeIndex = -1;
    open = false;
  }

  function clear() {
    selected = null;
    query = '';
    activeIndex = -1;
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
    } else if (event.key === 'Enter' && open && candidates.length) {
      event.preventDefault();
      choose(candidates[activeIndex < 0 ? 0 : activeIndex]);
    } else if (event.key === 'Backspace' && !query && selected !== null) {
      clear();
    }
  }
</script>

<div class="collection-typeahead">
  <input type="hidden" name="collectionId" value={selected ?? ''} />
  <input
    class="input tag-typeahead"
    type="text"
    value={query || selectedName}
    placeholder="Choose a collection"
    aria-label="Choose a collection"
    autocomplete="off"
    role="combobox"
    aria-autocomplete="list"
    aria-expanded={open && candidates.length > 0}
    aria-controls="collection-options"
    aria-activedescendant={activeIndex >= 0 ? `collection-option-${activeIndex}` : undefined}
    onfocus={() => open = true}
    onblur={() => { open = false; activeIndex = -1; }}
    oninput={(event) => {
      query = event.currentTarget.value;
      activeIndex = -1;
      open = true;
    }}
    onkeydown={handleKeydown}
  />
  {#if selected !== null}
    <button type="button" class="btn tag-remove" aria-label={`Clear ${selectedName}`} onclick={clear}>×</button>
  {/if}
  {#if open && candidates.length}
    <div id="collection-options" class="tag-options" role="listbox" tabindex="-1">
      {#each candidates as option, index}
        <button
          id={`collection-option-${index}`}
          class={activeIndex === index ? 'tag-option active' : 'tag-option'}
          type="button"
          tabindex="-1"
          role="option"
          aria-selected={selected === option.id}
          onmousedown={(event) => event.preventDefault()}
          onclick={() => choose(option)}
        >{option.name}</button>
      {/each}
    </div>
  {/if}
</div>
