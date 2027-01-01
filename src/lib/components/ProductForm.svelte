<script lang="ts">
  import { untrack } from 'svelte';
  import TagPicker from '$lib/components/TagPicker.svelte';
  import CollectionTypeahead from '$lib/components/CollectionTypeahead.svelte';
  import { productPath, sections, type ProductType } from '$lib/products';
  import type { getCollectionOptions, getTaxonomy, PolishCatalogEntry } from '$lib/server/catalog';

  interface Props {
    type: ProductType;
    taxonomy: ReturnType<typeof getTaxonomy>;
    collections: ReturnType<typeof getCollectionOptions>;
    selected?: PolishCatalogEntry;
    message?: string;
  }

  let { type, taxonomy, collections, selected, message }: Props = $props();
  let formType = $state(untrack(() => selected?.type ?? type));
  let formNailCareTypeId = $state(untrack(() => String(selected?.nailCareTypeId ?? '')));
  let formName = $state(untrack(() => selected?.name ?? ''));
  let formBrandId = $state(untrack(() => String(selected?.brandId ?? taxonomy.brands[0]?.id ?? '')));
  let formProductLineId = $state(untrack(() => String(selected?.productLineId ?? '')));
  const singular = $derived(sections[formType].singular);
  const shortName = $derived(formType === 'polish' ? 'Polish' : 'Product');
  const cats = ['color', 'finish', 'effect'] as const;

  $effect(() => {
    const line = taxonomy.productLines.find((item) => String(item.id) === formProductLineId);
    if (line && String(line.brandId) !== formBrandId) formProductLineId = '';
  });
</script>

<svelte:head><title>{selected ? `Edit ${selected.name}` : `Add ${singular}`} · SwatchBox</title></svelte:head>
{#if message}<p class="banner danger" role="alert">{message}</p>{/if}

<section class="form-page">
  <h1>{selected ? `Edit ${singular} #${selected.id}` : `Add ${singular}`}</h1>
  <form method="POST" action="?/saveProduct" class="panel form-stack">
    {#if selected}<input type="hidden" name="id" value={selected.id} />{/if}
    <div class="form-grid">
      <label>Type *
        <select required name="type" bind:value={formType}>
          <option value="polish">Polish</option>
          <option value="nail_care">Nail Care</option>
        </select>
      </label>
      {#if formType === 'nail_care'}
        <label>Nail Care Type *
          <select required name="nailCareTypeId" bind:value={formNailCareTypeId}>
            <option value="" disabled>Choose a nail care type</option>
            {#each taxonomy.nailCareTypes as careType}<option value={String(careType.id)}>{careType.name}</option>{/each}
          </select>
        </label>
      {/if}
      <label>Brand *
        <select required name="brandId" bind:value={formBrandId}>
          {#each taxonomy.brands as brand}<option value={String(brand.id)}>{brand.name}</option>{/each}
        </select>
      </label>
      <label>Product Line
        <select name="productLineId" bind:value={formProductLineId}>
          <option value="">None</option>
          {#each taxonomy.productLines.filter((line) => String(line.brandId) === formBrandId) as line}
            <option value={String(line.id)}>{line.name}</option>
          {/each}
        </select>
      </label>
      <label>New Product Line (optional)
        <input name="newProductLineName" maxlength="200" placeholder="Create under selected brand" />
      </label>
      <label>{shortName} Name * <input required name="name" bind:value={formName} maxlength="200" /></label>
      <label>Inventory ID <input name="inventoryId" value={selected?.inventoryId ?? ''} maxlength="100" /></label>
      <label>Product URL <input type="url" name="productUrl" value={selected?.productUrl ?? ''} maxlength="2048" placeholder="https://..." /></label>
    </div>
    <label>Collection
      <CollectionTypeahead options={collections} selectedId={selected?.collectionId ?? null} />
    </label>
    {#each cats as category}
      <fieldset>
        <legend>{category[0].toUpperCase() + category.slice(1)} tags</legend>
        <TagPicker {category} options={taxonomy.tags.filter((tag) => tag.category === category).map((tag) => tag.name)} selected={selected?.tags[category] ?? []} />
      </fieldset>
    {/each}
    <label>Shared Notes <textarea name="notes" rows="4">{selected?.notes ?? ''}</textarea></label>
    <div class="button-row">
      <a class="button" href={selected ? productPath(selected) : sections[type].path}>Cancel</a>
      <button class="button primary" type="submit">{selected ? 'Save Changes' : `Save ${shortName}`}</button>
    </div>
  </form>
</section>
