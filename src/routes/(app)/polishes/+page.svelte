<script lang="ts">
  import FilterMenu from '$lib/components/FilterMenu.svelte';
  import StarRating from '$lib/components/StarRating.svelte';
  import { goto } from '$app/navigation';
  import { onDestroy, tick } from 'svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  let filterForm = $state<HTMLFormElement>();
  let filterTimer: ReturnType<typeof setTimeout>;
  let filterError = $state('');

  onDestroy(() => clearTimeout(filterTimer));

  async function applyFilters() {
    clearTimeout(filterTimer);
    await tick();
    if (!filterForm) {
      filterError = 'Could not update filters. Please try again.';
      return;
    }
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(filterForm)) {
      if (typeof value === 'string') params.append(key, value);
    }
    try {
      await goto(`/polishes?${params}`, { keepFocus: true, noScroll: true, replaceState: true });
      filterError = '';
    } catch {
      filterError = 'Could not update filters. Please try again.';
    }
  }

  function searchChanged() {
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => void applyFilters(), 250);
  }

  const filterMenus = $derived([
    { category: 'brand', label: 'Brand', items: data.taxonomy.brands.map((item) => item.name), selected: data.filters.brands },
    { category: 'type', label: 'Type', items: data.taxonomy.types.map((item) => item.name), selected: data.filters.types },
    { category: 'color', label: 'Color', items: data.taxonomy.tags.filter((tag) => tag.category === 'color').map((item) => item.name), selected: data.filters.colors },
    { category: 'finish', label: 'Finish', items: data.taxonomy.tags.filter((tag) => tag.category === 'finish').map((item) => item.name), selected: data.filters.finishes },
    { category: 'effect', label: 'Effect', items: data.taxonomy.tags.filter((tag) => tag.category === 'effect').map((item) => item.name), selected: data.filters.effects }
  ]);
</script>

<svelte:head><title>Polishes · SwatchBox</title></svelte:head>

<section class="page-heading">
  <div>
    <h1>Polishes</h1>
    <p class="muted"><span class="mono">{data.polishes.length} / {data.totalPolishes}</span> entries</p>
  </div>
  <form id="polishes-filter-form" method="GET" bind:this={filterForm} class="inline-form" onsubmit={(event) => { event.preventDefault(); void applyFilters(); }}>
    <select name="sort" aria-label="Sort polishes" onchange={applyFilters}>
      <option value="name" selected={data.filters.sort === 'name'}>Name A–Z</option>
      <option value="brand" selected={data.filters.sort === 'brand'}>Brand A–Z</option>
      <option value="date" selected={data.filters.sort === 'date'}>Date Added (Newest)</option>
      <option value="myrating_desc" selected={data.filters.sort === 'myrating_desc'}>My Rating (High → Low)</option>
      <option value="myrating_asc" selected={data.filters.sort === 'myrating_asc'}>My Rating (Low → High)</option>
    </select>
    <button class="btn btn-sm preset-filled-surface-100-900" type="submit">Apply</button>
    <a class="btn btn-sm preset-filled-surface-50-950" href="/polishes">Reset</a>
  </form>
</section>

{#if filterError}<p class="banner danger" role="alert">{filterError}</p>{/if}

<div class="panel canvas-controls">
  <input class="sidebar-search" style="flex: 1 1 220px;" type="search" name="q" form="polishes-filter-form" value={data.filters.search}
    placeholder="Search name, brand, notes, Inventory ID" aria-label="Search polishes" oninput={searchChanged} />
  <div class="inline-form">
    {#each filterMenus as filter}<FilterMenu {...filter} formId="polishes-filter-form" onChange={applyFilters} />{/each}
  </div>
</div>

{#if data.polishes.length}
  <div class="tile-grid">
    {#each data.polishes as polish}
      <article class="polish-tile">
        <a class="swatch-box" href={`/polishes/${polish.id}`} aria-label={`View ${polish.name}`}>
          {#if polish.photos[0]}
            <img src={polish.photos.find((photo) => photo.cover)?.url ?? polish.photos[0].url} alt={`${polish.name} swatch`} />
          {:else}<span>No Photo</span>{/if}
          {#if polish.photos.length}<span class="photo-count">{polish.photos.length}</span>{/if}
        </a>
        <div class="tile-body">
          <a class="tile-title" title={polish.name} href={`/polishes/${polish.id}`}>{polish.name}</a>
          <div class="tile-brand">{polish.brand}</div>
          {#if polish.productUrl}
            <div class="tile-brand"><a href={polish.productUrl} target="_blank" rel="noopener noreferrer">View sale listing</a></div>
          {/if}
          {#if polish.collectionId && polish.collectionName}
            <div class="tile-brand"><a href={`/collections/${polish.collectionId}`}>{polish.collectionName}</a></div>
          {/if}
          <div class="tile-meta">
            <span class="preset-tonal badge">{polish.type}</span>
            {#if polish.inventoryId}<span class="preset-tonal badge mono">#{polish.inventoryId}</span>{/if}
          </div>
          <StarRating polishId={polish.id} value={polish.myRating} label={`Your rating for ${polish.name}`} />
        </div>
      </article>
    {/each}
  </div>
{:else}
  <div class="panel empty">
    <strong>No matching polishes.</strong>
    <p class="muted">Try changing your search or filters.</p>
    <a class="button" href="/polishes">Reset filters</a>
  </div>
{/if}
