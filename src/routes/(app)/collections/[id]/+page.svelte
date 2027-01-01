<script lang="ts">
  import ConfirmAction from '$lib/components/ConfirmAction.svelte';
  import { productPath } from '$lib/products';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const selected = $derived(data.selected);
</script>

<svelte:head><title>{selected.name} · SwatchBox</title></svelte:head>

<div class="flex items-center justify-between gap-3">
  <a class="btn btn-sm back" href="/collections">← Back to Collections</a>
  <div class="button-row flex items-center gap-2">
    <a class="btn btn-sm" href={`/collections/${selected.id}/edit`}>Edit</a>
    <ConfirmAction
      action="?/deleteCollection"
      fields={{ id: selected.id }}
      label="Delete"
      title={`Delete ${selected.name}?`}
      description="This removes the collection, but keeps every associated product. Products will no longer belong to this collection."
      confirmLabel="Delete Collection"
    />
  </div>
</div>

<section class="detail-grid">
  <div class="panel">
    <h1>{selected.name}</h1>
    {#if selected.imageUrl}
      <img class="detail-photo" src={selected.imageUrl} alt={`${selected.name} picture`} />
    {/if}
    {#if selected.description}<p>{selected.description}</p>{:else}<p class="muted">No description.</p>{/if}
    {#if selected.link}
      <p><a href={selected.link} target="_blank" rel="noreferrer">View collection link</a></p>
    {/if}
  </div>
  <div class="panel">
    <h2>Products ({selected.polishes.length})</h2>
    {#if selected.polishes.length}
      <div class="tile-grid">
        {#each selected.polishes as polish}
          <article class="polish-tile">
            <a class="swatch-box" href={productPath(polish)}>
              {#if polish.coverUrl}<img src={polish.coverUrl} alt={`${polish.name} swatch`} />{:else}<span>No Photo</span>{/if}
            </a>
            <div class="tile-body">
              <a class="tile-title" href={productPath(polish)}>{polish.name}</a>
              <div class="tile-brand">{polish.brand}</div>
            </div>
          </article>
        {/each}
      </div>
    {:else}
      <p class="muted">No products belong to this collection.</p>
    {/if}
  </div>
</section>
