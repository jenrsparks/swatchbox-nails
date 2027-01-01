<script lang="ts">
  import TagPicker from '$lib/components/TagPicker.svelte';
  import CollectionTypeahead from '$lib/components/CollectionTypeahead.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  let formName = $state('');
  let formBrandId = $state(data.taxonomy.brands[0]?.id ? String(data.taxonomy.brands[0].id) : '');
  const cats = ['color', 'finish', 'effect'] as const;
</script>

<svelte:head><title>Add Polish · SwatchBox</title></svelte:head>
{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

<section class="form-page">
  <h1>Add Polish</h1>
  <form method="POST" action="?/savePolish" class="panel form-stack">
    <div class="form-grid">
      <label>Brand *
        <select required name="brandId" bind:value={formBrandId}>
          {#each data.taxonomy.brands as brand}<option value={String(brand.id)}>{brand.name}</option>{/each}
        </select>
      </label>
      <label>Product Type *
        <select required name="typeId" value={data.taxonomy.types[0]?.id ?? ''}>
          {#each data.taxonomy.types as type}<option value={type.id}>{type.name}</option>{/each}
        </select>
      </label>
      <label>Polish Name * <input required name="name" bind:value={formName} maxlength="200" /></label>
      <label>Inventory ID <input name="inventoryId" maxlength="100" /></label>
      <label>Product URL <input type="url" name="productUrl" maxlength="2048" placeholder="https://..." /></label>
    </div>
    <label>Collection
      <CollectionTypeahead options={data.collections} selectedId={null} />
    </label>
    {#each cats as category}
      <fieldset>
        <legend>{category[0].toUpperCase() + category.slice(1)} tags</legend>
        <TagPicker {category} options={data.taxonomy.tags.filter((tag) => tag.category === category).map((tag) => tag.name)} selected={[]} />
      </fieldset>
    {/each}
    <label>Shared Notes <textarea name="notes" rows="4"></textarea></label>
    <div class="button-row">
      <a class="button" href="/polishes">Cancel</a>
      <button class="button primary" type="submit">Save Polish</button>
    </div>
  </form>
</section>
