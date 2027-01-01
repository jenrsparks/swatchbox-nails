<script lang="ts">
  import ConfirmAction from '$lib/components/ConfirmAction.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  let newBrandName = $state('');
</script>

<svelte:head><title>Brands · SwatchBox</title></svelte:head>
{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

<section class="page-heading"><div><h1>Brands</h1><p class="muted">Names are unique regardless of capitalization.</p></div></section>
{#if newBrandName.trim() && data.taxonomy.brands.some((brand) => brand.name.toLocaleLowerCase() === newBrandName.trim().toLocaleLowerCase())}
  <p class="banner warning">A brand with that name already exists.</p>
{/if}
<form class="panel inline-form" method="POST" action="?/addBrand">
  <input name="name" placeholder="Brand name" aria-label="Brand name" bind:value={newBrandName} required />
  <input type="url" name="website" placeholder="Website (optional)" aria-label="Website" />
  <button class="button primary" type="submit">Add Brand</button>
</form>
<div class="table-wrap">
  <table>
    <thead><tr><th>Brand</th><th>Website</th><th>Products</th><th>Actions</th></tr></thead>
    <tbody>
      {#each data.taxonomy.brands as brand}
        <tr>
          <td>
            <form method="POST" action="?/updateBrand" class="inline-form">
              <input type="hidden" name="id" value={brand.id} />
              <input name="name" value={brand.name} required />
              <input type="url" name="website" value={brand.website} placeholder="Website" />
              <button class="btn-sm" type="submit">Save</button>
            </form>
          </td>
          <td>{#if brand.website}<a href={brand.website} target="_blank" rel="noopener noreferrer">{brand.website}</a>{:else}—{/if}</td>
          <td>{brand.productCount}</td>
          <td><ConfirmAction action="?/deleteBrand" fields={{ id: brand.id }} label="Delete" title={`Delete ${brand.name}?`}
            description="This permanently removes the brand." confirmLabel="Delete Brand" disabled={brand.productCount > 0} /></td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
