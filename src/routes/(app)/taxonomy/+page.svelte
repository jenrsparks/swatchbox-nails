<script lang="ts">
  import ConfirmAction from '$lib/components/ConfirmAction.svelte';
  import TaxonomyTag from '$lib/components/TaxonomyTag.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  const cats = ['color'] as const;
</script>

<svelte:head><title>Tags &amp; Types · SwatchBox</title></svelte:head>
{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

<h1>Tags &amp; Types</h1>
<section class="panel">
  <h2>Nail Care Types</h2>
  <form method="POST" action="?/addType" class="inline-form"><input name="name" placeholder="New nail care type" required /><button class="button primary" type="submit">Add Type</button></form>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Type</th><th>In Use</th><th>Action</th></tr></thead>
      <tbody>
        {#each data.taxonomy.nailCareTypes as type}
          <tr>
            <td><form method="POST" action="?/updateType" class="inline-form"><input type="hidden" name="id" value={type.id} /><input name="name" value={type.name} required /><button class="btn-sm" type="submit">Rename</button></form></td>
            <td>{type.productCount}</td>
            <td><ConfirmAction action="?/deleteType" fields={{ id: type.id }} label="Delete" title={`Delete ${type.name}?`}
              description="This permanently removes the nail care type." confirmLabel="Delete Type" disabled={type.productCount > 0} /></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>
  <div class="taxonomy-grid">
    {#each [{ category: 'inclusion', label: 'Inclusion types' }, { category: 'opacity', label: 'Opacity' }, { category: 'effect', label: 'Effects' }] as group}
      <section class="panel">
        <h2>{group.label}</h2>
        {#if data.canManageDesignations}
          <form method="POST" action="?/addDesignation" class="inline-form">
            <input type="hidden" name="category" value={group.category} />
            <input name="name" placeholder="New choice" required />
            <button class="button primary" type="submit">Add</button>
          </form>
        {/if}
        {#each data.taxonomy.designations.filter((item) => item.category === group.category) as choice}
          {#if data.canManageDesignations}
            <form method="POST" action="?/renameDesignation" class="inline-form">
              <input type="hidden" name="id" value={choice.id} />
              <input name="name" value={choice.name} required />
              <button type="submit">Rename</button>
            </form>
            <ConfirmAction action="?/deleteDesignation" fields={{ id: choice.id }} label="Delete" title={`Delete ${choice.name}?`}
              description="Choices in use cannot be deleted." confirmLabel="Delete" />
          {:else}
            <span class="badge preset-tonal">{choice.name}</span>
          {/if}
        {/each}
      </section>
    {/each}
  </div>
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
