<script lang="ts">
  import ConfirmAction from '$lib/components/ConfirmAction.svelte';
  import TaxonomyTag from '$lib/components/TaxonomyTag.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  const cats = ['color', 'finish', 'effect'] as const;
</script>

<svelte:head><title>Tags &amp; Types · SwatchBox</title></svelte:head>
{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

<h1>Tags &amp; Types</h1>
<section class="panel">
  <h2>Product Types</h2>
  <form method="POST" action="?/addType" class="inline-form"><input name="name" placeholder="New product type" required /><button class="button primary" type="submit">Add Type</button></form>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Type</th><th>In Use</th><th>Action</th></tr></thead>
      <tbody>
        {#each data.taxonomy.types as type}
          <tr>
            <td><form method="POST" action="?/updateType" class="inline-form"><input type="hidden" name="id" value={type.id} /><input name="name" value={type.name} required /><button class="btn-sm" type="submit">Rename</button></form></td>
            <td>{type.polishCount}</td>
            <td><ConfirmAction action="?/deleteType" fields={{ id: type.id }} label="Delete" title={`Delete ${type.name}?`}
              description="This permanently removes the product type." confirmLabel="Delete Type" disabled={type.polishCount > 0} /></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>
<div class="taxonomy-grid">
  {#each cats as category}
    <section class="panel">
      <h2>{category[0].toUpperCase() + category.slice(1)}</h2>
      <form method="POST" action="?/addTag" class="inline-form">
        <input type="hidden" name="category" value={category} />
        <input name="name" placeholder={`New ${category}`} required />
        <button class="button primary" type="submit">Add</button>
      </form>
      <div class="tag-cloud">
        {#each data.taxonomy.tags.filter((tag) => tag.category === category) as tag}
          <TaxonomyTag id={tag.id} name={tag.name} />
        {/each}
      </div>
    </section>
  {/each}
</div>
