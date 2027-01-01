<script lang="ts">
  import ConfirmAction from '$lib/components/ConfirmAction.svelte';
  import { productPath } from '$lib/products';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.line.name} · SwatchBox</title></svelte:head>

<div class="flex items-center justify-between gap-3">
  <a class="btn btn-sm back" href={`/brands/${data.line.brandId}`}>← Back to {data.line.brand}</a>
  <div class="button-row flex items-center gap-2">
    <a class="btn btn-sm" href={`/brands/${data.line.brandId}/product-lines/${data.line.id}/edit`}>Edit</a>
    <ConfirmAction
      action="?/deleteProductLine"
      fields={{ id: data.line.id, brandId: data.line.brandId }}
      label="Delete"
      title={`Delete ${data.line.name}?`}
      description={data.line.productCount ? 'This line is in use. Reassign or clear its products before deleting.' : 'This permanently removes the empty product line.'}
      confirmLabel="Delete Product Line"
      disabled={data.line.productCount > 0}
    />
  </div>
</div>

<section class="panel">
  <h1>{data.line.name}</h1>
  <p class="muted">{data.line.brand} · {data.line.productCount} products</p>
</section>

<section class="panel">
  <h2>Products ({data.line.products.length})</h2>
  {#if data.line.products.length}
    <div class="tile-grid">
      {#each data.line.products as product}
        <article class="polish-tile">
          <a class="swatch-box" href={productPath(product)}>
            {#if product.coverUrl}<img src={product.coverUrl} alt={`${product.name} swatch`} />{:else}<span>No Photo</span>{/if}
          </a>
          <div class="tile-body">
            <a class="tile-title" href={productPath(product)}>{product.name}</a>
            <div class="tile-brand">{product.brand}</div>
          </div>
        </article>
      {/each}
    </div>
  {:else}<p class="muted">No products belong to this line.</p>{/if}
</section>
