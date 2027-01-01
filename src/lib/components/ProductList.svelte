<script lang="ts">
  import FilterMenu from '$lib/components/FilterMenu.svelte';
  import StarRating from '$lib/components/StarRating.svelte';
  import { goto } from '$app/navigation';
  import { onDestroy, tick } from 'svelte';
  import { productPath, sections } from '$lib/products';
  import type { listLoad } from '$lib/server/product-pages';

  let { data }: { data: Awaited<ReturnType<ReturnType<typeof listLoad>>> } = $props();
  const section = $derived(sections[data.type]);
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
      await goto(`${section.path}?${params}`, { keepFocus: true, noScroll: true, replaceState: true });
      filterError = '';
    } catch {
      filterError = 'Could not update filters. Please try again.';
    }
  }

  function searchChanged() {
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => void applyFilters(), 250);
  }

  // A selected value stays listed, so it can be unchecked, even if no product uses it any more.
  function menu(category: string, label: string, items: string[], selected: string[], emptySelected?: boolean) {
    return { category, label, items: [...new Set([...items, ...selected])], selected, emptyChoice: emptySelected !== undefined, emptySelected };
  }

  const filterMenus = $derived([
    menu('brand', 'Brand', data.options.brands, data.filters.brands),
    menu('productLine', 'Product Line', data.options.productLines, data.filters.productLines),
    ...(data.type === 'nail_care' ? [menu('careType', 'Nail Care Type', data.options.careTypes, data.filters.careTypes)] : []),
    menu('color', 'Color', data.options.colors, data.filters.colors),
    ...(data.type === 'polish' ? [
      menu('magnetic', 'Magnetic', ['true', 'false'], data.filters.magnetic),
      menu('inclusion', 'Inclusion', data.options.inclusions, data.filters.inclusions, data.filters.noInclusions),
      menu('opacity', 'Opacity', data.options.opacities, data.filters.opacities, data.filters.noOpacity),
      menu('effect', 'Effect', data.options.effects, data.filters.effects, data.filters.noEffects),
      menu('review', 'Review', ['needed'], data.filters.review)
    ] : [])
  ]);
</script>

<svelte:head><title>{section.title} · SwatchBox</title></svelte:head>

<section class="page-heading">
  <div>
    <h1>{section.title}</h1>
    <p class="muted"><span class="mono">{data.products.length} / {data.total}</span> entries</p>
  </div>
  <div class="header-right">
    <a class="btn preset-filled-primary-500 button primary" href={`${section.path}/new`}>+ Add {section.singular}</a>
    <form id="polishes-filter-form" method="GET" bind:this={filterForm} class="inline-form" onsubmit={(event) => { event.preventDefault(); void applyFilters(); }}>
      <select name="sort" aria-label={`Sort ${section.plural}`} onchange={applyFilters}>
        <option value="name" selected={data.filters.sort === 'name'}>Name A–Z</option>
        <option value="brand" selected={data.filters.sort === 'brand'}>Brand A–Z</option>
        <option value="date" selected={data.filters.sort === 'date'}>Date Added (Newest)</option>
        <option value="myrating_desc" selected={data.filters.sort === 'myrating_desc'}>My Rating (High → Low)</option>
        <option value="myrating_asc" selected={data.filters.sort === 'myrating_asc'}>My Rating (Low → High)</option>
      </select>
      <button class="btn btn-sm preset-filled-surface-100-900" type="submit">Apply</button>
      <a class="btn btn-sm preset-filled-surface-50-950" href={section.path}>Reset</a>
    </form>
  </div>
</section>

{#if filterError}<p class="banner danger" role="alert">{filterError}</p>{/if}

<div class="panel canvas-controls">
  <input class="sidebar-search" style="flex: 1 1 220px;" type="search" name="q" form="polishes-filter-form" value={data.filters.search}
    placeholder="Search name, brand, notes, Inventory ID" aria-label={`Search ${section.plural}`} oninput={searchChanged} />
  <div class="inline-form">
    {#each filterMenus as filter}<FilterMenu {...filter} formId="polishes-filter-form" onChange={applyFilters} />{/each}
  </div>
</div>

{#if data.products.length}
  <div class="tile-grid">
    {#each data.products as polish}
      <article class="polish-tile">
        <a class="swatch-box" href={productPath(polish)} aria-label={`View ${polish.name}`}>
          {#if polish.photos[0]}
            <img src={polish.photos.find((photo) => photo.cover)?.url ?? polish.photos[0].url} alt={`${polish.name} swatch`} />
          {:else}<span>No Photo</span>{/if}
          {#if polish.photos.length}<span class="photo-count">{polish.photos.length}</span>{/if}
        </a>
        <div class="tile-body">
          <a class="tile-title" title={polish.name} href={productPath(polish)}>{polish.name}</a>
          <div class="tile-brand">{polish.brand}</div>
          {#if polish.collectionId && polish.collectionName}
            <div class="tile-brand"><a href={`/collections/${polish.collectionId}`}>{polish.collectionName}</a></div>
          {/if}
          <div class="tile-meta">
            {#if polish.type === 'polish' && polish.designations.needsReview}<span class="preset-tonal badge">Needs review</span>{/if}
            {#if polish.nailCareType}<span class="preset-tonal badge">{polish.nailCareType}</span>{/if}
            {#if polish.inventoryId}<span class="preset-tonal badge mono">#{polish.inventoryId}</span>{/if}
          </div>
          <StarRating polishId={polish.id} value={polish.myRating} label={`Your rating for ${polish.name}`} />
        </div>
      </article>
    {/each}
  </div>
{:else}
  <div class="panel empty">
    <strong>No matching {section.plural}.</strong>
    <p class="muted">Try changing your search or filters.</p>
    <a class="button" href={section.path}>Reset filters</a>
  </div>
{/if}
