<script lang="ts">
  import PolishPicker from '$lib/components/PolishPicker.svelte';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  const selected = $derived(data.line.products.map((product) => ({
    id: product.id,
    name: product.name,
    brand: product.brand
  })));
</script>

<svelte:head><title>Edit {data.line.name} · SwatchBox</title></svelte:head>
{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

<section class="form-page">
  <h1>Edit Product Line</h1>
  <form method="POST" action="?/saveProductLine" class="panel form-stack">
    <input type="hidden" name="id" value={data.line.id} />
    <input type="hidden" name="brandId" value={data.line.brandId} />
    <label>Product Line Name * <input name="name" value={data.line.name} maxlength="200" required /></label>
    <fieldset>
      <legend>Products</legend>
      <PolishPicker options={data.options} {selected} />
    </fieldset>
    <div class="button-row">
      <a class="button" href={`/brands/${data.line.brandId}/product-lines/${data.line.id}`}>Cancel</a>
      <button class="button primary" type="submit">Save Changes</button>
    </div>
  </form>
</section>
