<script lang="ts">
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
</script>

<svelte:head><title>Collections · SwatchBox</title></svelte:head>

<section class="page-heading">
  <div>
    <h1>Collections</h1>
    <p class="muted"><span class="mono">{data.collections.length}</span> entries</p>
  </div>
  <a class="btn preset-filled-primary-500 button primary" href="/collections/new">+ Add Collection</a>
</section>

<form method="GET" class="panel canvas-controls">
  <input
    class="sidebar-search"
    style="flex: 1 1 220px;"
    type="search"
    name="q"
    value={data.filters.search}
    placeholder="Search collection name, description, link, or products"
    aria-label="Search collections"
  />
  <select name="sort" aria-label="Sort collections">
    <option value="name" selected={data.filters.sort === 'name'}>Name A–Z</option>
    <option value="date" selected={data.filters.sort === 'date'}>Date Added (Newest)</option>
  </select>
  <button class="btn btn-sm preset-filled-surface-100-900" type="submit">Apply</button>
  <a class="btn btn-sm preset-filled-surface-50-950" href="/collections">Reset</a>
</form>

{#if data.collections.length}
  <div class="tile-grid">
    {#each data.collections as collection}
      <article class="polish-tile">
        <div class="swatch-box">
          {#if collection.imageUrl}
            <img src={collection.imageUrl} alt={`${collection.name} picture`} />
          {:else if collection.polishes[0]?.coverUrl}
            <img src={collection.polishes[0].coverUrl} alt={`${collection.name} cover`} />
          {:else}
            <span>No Product Photos</span>
          {/if}
        </div>
        <div class="tile-body">
          <a class="tile-title" href={`/collections/${collection.id}`}>{collection.name}</a>
          <div class="tile-brand">{collection.polishes.length} product{collection.polishes.length === 1 ? '' : 's'}</div>
          {#if collection.description}<p class="muted">{collection.description}</p>{/if}
        </div>
      </article>
    {/each}
  </div>
{:else}
  <div class="panel empty">
    <strong>No matching collections.</strong>
    <p class="muted">Try changing your search or create a new collection.</p>
    <a class="button" href="/collections">Reset filters</a>
  </div>
{/if}
