<script lang="ts">
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
</script>

<svelte:head><title>Sets · SwatchBox</title></svelte:head>

<section class="page-heading">
  <div>
    <h1>Sets</h1>
    <p class="muted"><span class="mono">{data.sets.length}</span> entries</p>
  </div>
  <a class="btn preset-filled-primary-500 button primary" href="/sets/new">+ Add Set</a>
</section>

<form method="GET" class="panel canvas-controls">
  <input
    class="sidebar-search"
    style="flex: 1 1 220px;"
    type="search"
    name="q"
    value={data.filters.search}
    placeholder="Search set name, description, link, or polishes"
    aria-label="Search sets"
  />
  <select name="sort" aria-label="Sort sets">
    <option value="name" selected={data.filters.sort === 'name'}>Name A–Z</option>
    <option value="date" selected={data.filters.sort === 'date'}>Date Added (Newest)</option>
  </select>
  <button class="btn btn-sm preset-filled-surface-100-900" type="submit">Apply</button>
  <a class="btn btn-sm preset-filled-surface-50-950" href="/sets">Reset</a>
</form>

{#if data.sets.length}
  <div class="tile-grid">
    {#each data.sets as set}
      <article class="polish-tile">
        <div class="swatch-box">
          {#if set.imageUrl}
            <img src={set.imageUrl} alt={`${set.name} picture`} />
          {:else if set.polishes[0]?.coverUrl}
            <img src={set.polishes[0].coverUrl} alt={`${set.name} cover`} />
          {:else}
            <span>No Polish Photos</span>
          {/if}
        </div>
        <div class="tile-body">
          <a class="tile-title" href={`/sets/${set.id}`}>{set.name}</a>
          <div class="tile-brand">{set.polishes.length} polish{set.polishes.length === 1 ? '' : 'es'}</div>
          {#if set.description}<p class="muted">{set.description}</p>{/if}
        </div>
      </article>
    {/each}
  </div>
{:else}
  <div class="panel empty">
    <strong>No matching sets.</strong>
    <p class="muted">Try changing your search or create a new set.</p>
    <a class="button" href="/sets">Reset filters</a>
  </div>
{/if}
