<script lang="ts">
  import { productPath } from '$lib/products';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  let lineModal: HTMLDialogElement;
</script>

<svelte:head><title>{data.brand.name} · SwatchBox</title></svelte:head>

<div class="flex items-center justify-between gap-3">
  <a class="btn btn-sm back" href="/brands">← Back to Brands</a>
</div>

<section class="panel">
  <h1>{data.brand.name}</h1>
  {#if data.brand.website}<p><a href={data.brand.website} target="_blank" rel="noreferrer">View Website</a></p>{/if}
  <p class="muted">{data.brand.productCount} products</p>
</section>

<section class="panel">
  <h2>Product Lines ({data.brand.lines.length})</h2>
  {#if data.brand.lines.length}
    <div class="tile-grid">
      {#each data.brand.lines as line}
        <article class="polish-tile">
          <a class="tile-title" href={`/brands/${data.brand.id}/product-lines/${line.id}`}>{line.name}</a>
          <div class="tile-meta">
            {#each line.previews as preview}
              <img src={preview.url} alt="" style="width:48px;height:48px;object-fit:cover" />
            {/each}
            {#if line.productCount > 3}<span class="muted">+{line.productCount - 3}</span>{/if}
          </div>
          <div class="tile-brand">{line.productCount} products</div>
        </article>
      {/each}
    </div>
  {:else}<p class="muted">No product lines yet.</p>{/if}
  <div class="mt-3">
    <button class="button" type="button" onclick={() => lineModal.showModal()}>+ Add Product Line</button>
  </div>
</section>

<dialog bind:this={lineModal} class="panel">
  <form method="POST" action="?/addProductLine" class="form-stack">
    <h2>Add Product Line</h2>
    <label>Product Line Name *
      <input name="name" maxlength="200" required />
    </label>
    <div class="button-row">
      <button class="button" type="button" onclick={() => lineModal.close()}>Cancel</button>
      <button class="button primary" type="submit">Add Product Line</button>
    </div>
  </form>
</dialog>

<section class="panel">
  <h2>Polishes ({data.brand.polishes.length})</h2>
  {#if data.brand.polishes.length}
    <div class="tile-grid">
      {#each data.brand.polishes as polish}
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
  {:else}<p class="muted">No polishes yet.</p>{/if}
</section>

<section class="panel">
  <h2>Nail Care Products ({data.brand.nailCareProducts.length})</h2>
  {#if data.brand.nailCareProducts.length}
    <div class="tile-grid">
      {#each data.brand.nailCareProducts as product}
        <article class="polish-tile">
          <a class="swatch-box" href={productPath(product)}>
            {#if product.coverUrl}<img src={product.coverUrl} alt={`${product.name} picture`} />{:else}<span>No Photo</span>{/if}
          </a>
          <div class="tile-body">
            <a class="tile-title" href={productPath(product)}>{product.name}</a>
            <div class="tile-brand">{product.brand}</div>
          </div>
        </article>
      {/each}
    </div>
  {:else}<p class="muted">No nail care products yet.</p>{/if}
</section>
