<script lang="ts">
  import { untrack } from "svelte";
  import TagPicker from "$lib/components/TagPicker.svelte";
  import CollectionTypeahead from "$lib/components/CollectionTypeahead.svelte";
	import MultiCombobox from "$lib/components/MultiCombobox.svelte";
  import { productPath, sections, type ProductType } from "$lib/products";
  import type {
    getCollectionOptions,
    getTaxonomy,
    PolishCatalogEntry,
  } from "$lib/server/catalog";

  interface Props {
    type: ProductType;
    taxonomy: ReturnType<typeof getTaxonomy>;
    collections: ReturnType<typeof getCollectionOptions>;
    selected?: PolishCatalogEntry;
    message?: string;
  }

  let { type, taxonomy, collections, selected, message }: Props = $props();
  let formType = $state(untrack(() => selected?.type ?? type));
  let formNailCareTypeId = $state(
    untrack(() => String(selected?.nailCareTypeId ?? "")),
  );
  let formName = $state(untrack(() => selected?.name ?? ""));
  let formBrandId = $state(
    untrack(() => String(selected?.brandId ?? taxonomy.brands[0]?.id ?? "")),
  );
  let formProductLineId = $state(
    untrack(() => String(selected?.productLineId ?? "")),
  );
  const singular = $derived(sections[formType].singular);
  const shortName = $derived(formType === "polish" ? "Polish" : "Product");

  $effect(() => {
    const line = taxonomy.productLines.find(
      (item) => String(item.id) === formProductLineId,
    );
    if (line && String(line.brandId) !== formBrandId) formProductLineId = "";
  });
</script>

<svelte:head>
  <title
    >{selected ? `Edit ${selected.name}` : `Add ${singular}`} · SwatchBox</title
  >
</svelte:head>
{#if message}<p class="banner danger" role="alert">{message}</p>{/if}

<section class="form-page">
  <h1>{selected ? `Edit ${singular}` : `Add ${singular}`}</h1>

  {#if selected?.designations.needsReview}
    <div class="card preset-tonal-error w-full text-center">
      <header>
        <strong>Needs Review</strong>
      </header>
      <article>
        <p class="muted italic pl-18 pr-18">
          This {singular.toLowerCase()} is flagged for review. Once you have updated
          all appropriate fields, choose the 'Save & Mark Reviewed' button; this
          banner will go away.
        </p>
        <strong>Legacy Classifications:</strong>
        <div>
          {#each selected.legacyDesignations as legacy}
            <span class="badge preset-tonal mr-3 ml-3 mb-4">
              {legacy.category}: {legacy.name}
            </span>
          {:else}<p>No legacy classifications recorded.</p>{/each}
        </div>
      </article>
    </div>
  {/if}

  <form method="POST" action="?/saveProduct" class="card bg-surface-100-900 mx-auto w-full max-w-full space-y-4 p-4 mt-4">

	<fieldset class="fieldset space-y-2">
    <legend class="legend">Basic Information</legend>

    {#if selected}<input type="hidden" name="id" value={selected.id} />{/if}
    <div class="form-grid">

      <label class="label">
        <span class="label-text">Type *</span>
        <select class="select" required name="type" bind:value={formType}>
          <option value="polish">Polish</option>
          <option value="nail_care">Nail Care</option>
        </select>
      </label>

      {#if formType === "nail_care"}
        <label class="label">
          <span class="label-text">Nail Care Type *</span>
          <select
            required
            name="nailCareTypeId"
            bind:value={formNailCareTypeId}
          >
            <option value="" disabled>Choose a nail care type</option>
            {#each taxonomy.nailCareTypes as careType}<option
                value={String(careType.id)}
              >
                {careType.name}
              </option>{/each}
          </select>
        </label>
      {/if}

      <label class="label">
        <span class="label-text">Brand *</span>
        <select class="select" required name="brandId" bind:value={formBrandId}>
          {#each taxonomy.brands as brand}<option value={String(brand.id)}>
              {brand.name}
            </option>{/each}
        </select>
      </label>

      <label class="label">
        <span class="label-text">{shortName} Name *</span>
        <input
          class="input"
          required
          name="name"
          bind:value={formName}
          maxlength="200"
        />
      </label>

      <label class="label">
        <span class="label-text">Product Line</span>
        <select
          class="select"
          name="productLineId"
          bind:value={formProductLineId}
        >
          <option value="">None</option>
          {#each taxonomy.productLines.filter((line) => String(line.brandId) === formBrandId) as line}
            <option value={String(line.id)}>{line.name}</option>
          {/each}
        </select>
      </label>

      <label class="label">
        <span class="label-text">Inventory ID</span>
        <input
          class="input"
          name="inventoryId"
          value={selected?.inventoryId ?? ""}
          maxlength="100"
        />
      </label>

      <label class="label">
        <span class="label-text">Product URL</span>
        <input
          class="input"
          type="url"
          name="productUrl"
          value={selected?.productUrl ?? ""}
          maxlength="2048"
          placeholder="https://..."
        />
      </label>

      <label class="label">
        <span class="label-text">Collection</span>
        <select class="select">
          <option value="">None</option>
          {#each collections as choice}
          <option
            value={choice.name}
            selected={selected?.designations.opacity === choice.name}
          >
            {choice.name}
          </option>
          {/each}
        </select>
      </label>
    </div>
  </fieldset>

  <fieldset class="fieldset space-y-2">
    <legend class="legend">Visual Characteristics</legend>
    <MultiCombobox
      items={taxonomy.tags.filter((tag) => tag.category === "color").map((tag) => ({ label: tag.name, value: tag.name }))}
      value={selected?.tags.color ?? []}
      name="color"
      label="Colors"
    />

    {#if formType === "polish"}
      {#if selected?.designations.legacyPending}
        <p>Legacy classifications will be mapped when this product is saved as a polish. Review them afterward.</p>
      {:else}

      <span class="flex w-full">
        <label class="label">
          <span class="label-text">Magnetic</span>
          <select class="select" name="magnetic">
            <option value="" selected={!selected}>Unspecified</option>
            <option value="true" selected={selected?.designations.magnetic === true}>Yes</option>
            <option value="false" selected={selected?.designations.magnetic === false}>No</option>
          </select>
        </label>

        <label class="label">
          <span class="label-text">Opacity</span>
          <select class="select" name="opacity">
            <option value="">Unspecified</option>
            {#each taxonomy.designations.filter((item) => item.category === "opacity") as choice}
              <option
                value={choice.name}
                selected={selected?.designations.opacity === choice.name}
              >
                {choice.name}
              </option>
            {/each}
          </select>
        </label>
        </span>
        <span class="flex w-full">
        
        <MultiCombobox
          items={taxonomy.designations.filter((item) => item.category === "inclusion").map((item) => ({ label: item.name, value: item.name }))}
          value={selected?.designations["inclusion"] ?? []}
          name={"inclusion"}
          label={"Inclusions"}
        />

        <MultiCombobox
          items={taxonomy.designations.filter((item) => item.category === "effect").map((item) => ({ label: item.name, value: item.name }))}
          value={selected?.designations["effect"] ?? []}
          name={"effect"}
          label={"Effects"}
        />
</span>
        

      {/if}
    {/if}

    </fieldset>
    <label class="label">
      <span class="label-text">Product Notes</span>
      <textarea name="notes" rows="4">
        {selected?.notes ?? ""}
      </textarea>
    </label>
    <div class="button-row">
      <a
        class="button btn"
        href={selected ? productPath(selected) : sections[type].path}
      >
        Cancel
      </a>
      <button class="button btn preset-filled-primary-300-700" type="submit">
        {selected ? "Save Changes" : `Save ${shortName}`}
      </button>
      {#if selected && formType === "polish" && !selected.designations.legacyPending}
        {#if selected.designations.needsReview}
          <button
            class="button btn preset-filled-success-200-800"
            type="submit"
            name="reviewAction"
            value="reviewed"
          >
            Save & Mark Reviewed
          </button>
          <!-- {:else}
          <button class="button btn preset-filled-warning-200-800" type="submit" name="reviewAction" value="reopen">Mark 'Needs Review'</button> -->
        {/if}
      {/if}
    </div>
  </form>
</section>
