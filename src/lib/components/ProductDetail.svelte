<script lang="ts">
  import FileUploader from "$lib/components/FileUploader.svelte";
  import StarRating from "$lib/components/StarRating.svelte";
  import ConfirmAction from "$lib/components/ConfirmAction.svelte";
  import { Carousel } from "@skeletonlabs/skeleton-svelte";
  import { BookImage } from "@lucide/svelte";
  import { productPath, sections } from "$lib/products";
  import type { PolishCatalogEntry } from "$lib/server/catalog";

  let { data }: { data: { selected: PolishCatalogEntry } } = $props();
  let carouselPage = $state(0);
  let carouselInitialized = $state(false);
  let personalNoteEditing = $state(false);
  const selected = $derived(data.selected);
  let personalNoteDraft = $state("");

  $effect(() => {
    if (!personalNoteEditing) {
      personalNoteDraft = selected.personalNote;
    }
  });

  $effect(() => {
    if (selected.photos.length === 0) {
      carouselPage = 0;
      carouselInitialized = false;
      return;
    }

    if (!carouselInitialized) {
      const coverIndex = selected.photos.findIndex((photo) => photo.cover);
      carouselPage = coverIndex >= 0 ? coverIndex : 0;
      carouselInitialized = true;
    } else if (carouselPage >= selected.photos.length) {
      carouselPage = selected.photos.length - 1;
    }
  });

  function pageChanged(details: { page: number }) {
    carouselPage = details.page;
  }

  function ratingColor(username: string, active: boolean): string {
    if (!active) return "#6b7280";
    if (username.toLocaleLowerCase() === "mike") return "#2a6f7f";
    if (username.toLocaleLowerCase() === "jen") return "#b56576";
    return "#6b7280";
  }

  function startPersonalNoteEdit() {
    personalNoteDraft = selected.personalNote;
    personalNoteEditing = true;
  }

  function cancelPersonalNoteEdit() {
    personalNoteDraft = selected.personalNote;
    personalNoteEditing = false;
  }
</script>

<svelte:head><title>{selected.name} · SwatchBox</title></svelte:head>

<div class="flex items-center justify-between gap-3">
  <a class="btn btn-sm back" href={sections[selected.type].path}>← Back to {sections[selected.type].title}</a>
  <div class="button-row flex items-center gap-2">
    <a class="btn btn-sm" href={`${productPath(selected)}/edit`}>Edit</a>
    <ConfirmAction
      action="?/deletePolish"
      fields={{ id: selected.id }}
      label="Delete"
      title={`Delete #${selected.id} ${selected.name}?`}
      description="This permanently removes the product, its photos and ratings. Its ID will not be reused."
      confirmLabel="Delete Permanently"
    />
  </div>
</div>

<section class="detail-grid">
  <div class="panel">
    <div class="detail-top">
      <div>
        <div class="tile-meta">
          {#if selected.nailCareType}<span class="preset-tonal badge">{selected.nailCareType}</span>{/if}
          {#if selected.type === 'polish' && selected.designations.needsReview}<span class="preset-tonal badge">Needs review</span>{/if}
          {#if selected.inventoryId}<span class="preset-tonal badge mono">
              #{selected.inventoryId}
            </span>{/if}
        </div>
        <div
          class="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
        >
          <h1>{selected.name}</h1>
          <span>
            <StarRating
              polishId={selected.id}
              value={selected.myRating}
              label={`Your rating for ${selected.name}`}
              size="lg"
              showClear
            />
          </span>
        </div>
        <p class="tile-brand">{selected.brand}</p>
        {#if selected.productUrl}
          <p class="tile-brand"><a href={selected.productUrl} target="_blank" rel="noopener noreferrer">View Website Listing</a></p>
        {/if}
        {#if selected.collectionId && selected.collectionName}
          <p class="tile-brand">Collection: <a href={`/collections/${selected.collectionId}`}>{selected.collectionName}</a></p>
        {/if}
        {#if selected.productLineId && selected.productLineName}
          <p class="tile-brand">Product Line: <a href={`/brands/${selected.brandId}/product-lines/${selected.productLineId}`}>{selected.productLineName}</a></p>
        {/if}
      </div>
    </div>
    <div class="min-w-0 space-y-1 mb-6">
      <strong class="block">Color:</strong>
      <div class="flex flex-wrap gap-1">
        {#each selected.tags.color as tag}
          <span class="badge preset-tonal whitespace-nowrap">{tag}</span>
        {:else}
          <span>—</span>
        {/each}
      </div>
    </div>
    {#if selected.type === 'polish'}
      <div class="mb-6">
        <p><strong>Magnetic:</strong> {selected.designations.magnetic ? 'Yes' : 'No'}</p>
        <p><strong>Inclusion types:</strong> {selected.designations.inclusion.join(', ') || '—'}</p>
        <p><strong>Opacity:</strong> {selected.designations.opacity ?? '—'}</p>
        <p><strong>Effects:</strong> {selected.designations.effect.join(', ') || '—'}</p>
      </div>
    {/if}
    <div class="mb-6">
      <h2>Shared Notes</h2>
      <p>{selected.notes || "No shared notes."}</p>
    </div>

    <hr/>
    <div class="flex items-center justify-between gap-3">
      <h2>Personal Note <span class="muted">(Private)</span></h2>
      {#if !personalNoteEditing}
        <button
          class="btn btn-sm preset-outlined-surface-200-800"
          type="button"
          onclick={startPersonalNoteEdit}
        >
          Edit
        </button>
      {/if}
    </div>

    {#if personalNoteEditing}
      <form method="POST" action="?/savePersonalNote" class="personal-note form-stack">
        <input type="hidden" name="polishId" value={selected.id} />
        <textarea
          name="note"
          rows="4"
          maxlength="10000"
          placeholder="Private note only you can see"
          bind:value={personalNoteDraft}
        ></textarea>
        <div class="flex items-center gap-2">
          <button class="button btn primary preset-filled-brand" type="submit">Save Note</button>
          <button class="button" type="button" onclick={cancelPersonalNoteEdit}>Cancel</button>
        </div>
      </form>
    {:else}
      <p>{selected.personalNote || "No personal note."}</p>
    {/if}

  </div>

  <div class="panel">
    <h2>Photos ({selected.photos.length})</h2>
    {#if selected.photos.length}
      <Carousel
        slideCount={selected.photos.length}
        slidesPerPage={3}
        spacing="8px"
        loop
        autoplay={{ delay: 5000 }}
        allowMouseDrag
        page={carouselPage}
        onPageChange={pageChanged}
      >
        <div class="relative">
          <Carousel.Control>
            <Carousel.PrevTrigger
              class="photo-carousel-control absolute top-[50%] left-2 z-10 btn-icon preset-filled translate-y-[-50%]"
              aria-label="Previous photo"
            >
              <span aria-hidden="true">←</span>
            </Carousel.PrevTrigger>
            <Carousel.NextTrigger
              class="photo-carousel-control absolute top-[50%] right-2 z-10 btn-icon preset-filled translate-y-[-50%]"
              aria-label="Next photo"
            >
              <span aria-hidden="true">→</span>
            </Carousel.NextTrigger>
          </Carousel.Control>
          <Carousel.ItemGroup>
            {#each selected.photos as photo, index}
              <Carousel.Item {index} class="photo-carousel-item">
                <img
                  class="detail-photo"
                  src={photo.url}
                  alt={photo.label || selected.name}
                />
                {#if !photo.cover}
                  <form method="POST" action="?/setCover" class="photo-cover-action">
                    <input type="hidden" name="photoId" value={photo.id} />
                    <button
                      class="badge-icon preset-tonal-surface"
                      type="submit"
                      aria-label={`Set photo ${photo.id} as cover`}
                      title="Set as cover"
                    >
                      <BookImage size={12} />
                    </button>
                  </form>
                {:else}
                  <span
                    class="badge-icon preset-tonal-surface photo-cover-current"
                    aria-label={`Photo ${photo.id} is the cover`}
                    title="Cover photo"
                  >
                    <BookImage size={12} />
                  </span>
                {/if}
                <ConfirmAction
                  action="?/removePhoto"
                  fields={{ photoId: photo.id }}
                  label="Remove"
                  ariaLabel={`Remove photo ${photo.id}`}
                  icon="x"
                  buttonClass="photo-delete-action"
                  title="Remove photo?"
                  description="This permanently removes the selected photo."
                  confirmLabel="Remove Photo"
                />
              </Carousel.Item>
            {/each}
          </Carousel.ItemGroup>
        </div>
      </Carousel>
    {:else}
      <div class="photo-empty">No photos yet</div>
    {/if}

    <FileUploader
      id={selected.id}
      idName="polishId"
      maxFiles={10}
      action="?/uploadPhoto"
      accept="image/*,.heic,.heif"
      message="Maximum 25 MB. Images are resized to 2048 px and stripped of metadata; the original is not retained."
    />
  </div>
</section>
