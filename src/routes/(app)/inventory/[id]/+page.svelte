<script lang="ts">
  import FileUploader from "$lib/components/FileUploader.svelte";
  import StarRating from "$lib/components/StarRating.svelte";
  import ConfirmAction from "$lib/components/ConfirmAction.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  let activePhotoId = $state<number | null>(null);
  const cats = ["color", "finish", "effect"] as const;
  const selected = $derived(data.selected);
  const activePhoto = $derived(
    selected.photos.find((photo) => photo.id === activePhotoId) ??
      selected.photos.find((photo) => photo.cover) ??
      selected.photos[0],
  );

  function ratingColor(username: string, active: boolean): string {
    if (!active) return "#6b7280";
    if (username.toLocaleLowerCase() === "mike") return "#2a6f7f";
    if (username.toLocaleLowerCase() === "jen") return "#b56576";
    return "#6b7280";
  }
</script>

<svelte:head><title>{selected.name} · SwatchBox</title></svelte:head>

<div class="flex items-center justify-between gap-3">
  <a class="btn btn-sm back" href="/inventory">← Back to Inventory</a>
  <div class="button-row flex items-center gap-2">
    <a class="btn btn-sm" href={`/inventory/${selected.id}/edit`}>Edit</a>
    <ConfirmAction
      action="?/deletePolish"
      fields={{ id: selected.id }}
      label="Delete"
      title={`Delete #${selected.id} ${selected.name}?`}
      description="This permanently removes the polish, its photos and ratings. Its ID will not be reused."
      confirmLabel="Delete Permanently"
    />
  </div>
</div>

<section class="detail-grid">
  <div class="panel">
    <div class="detail-top">
      <div>
        <div class="tile-meta">
          <span class="preset-tonal badge">{selected.type}</span>
          {#if selected.collectionId}<span class="preset-tonal badge mono">
              #{selected.collectionId}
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
      </div>
    </div>
    <div class="grid auto-cols-fr grid-flow-col gap-4 min-w-0 mb-6">
      {#each cats as category}
        <div class="min-w-0 space-y-1">
          <strong class="block">{category[0].toUpperCase() + category.slice(1)}:</strong>
          <div class="flex flex-wrap gap-1">
            {#each selected.tags[category] as tag}
              <span class="badge preset-tonal whitespace-nowrap">{tag}</span>
            {:else}
              <span>—</span>
            {/each}
          </div>
        </div>
      {/each}
    </div>
    <div class="mb-6">
      <h2>Shared Notes</h2>
      <p>{selected.notes || "No shared notes."}</p>
    </div>

    <h2>Personal Note <span class="muted">(Private)</span></h2>
    <form method="POST" action="?/savePersonalNote">
      <input type="hidden" name="polishId" value={selected.id} />
      <textarea
        name="note"
        rows="4"
        placeholder="Private note only you can see"
        >{selected.personalNote}</textarea
      >
      <button class="button primary" type="submit">Save Note</button>
    </form>

  </div>

  <div class="panel">
    <h2>Photos ({selected.photos.length})</h2>
    {#if selected.photos.length}
      {#if activePhoto}
        <img
          class="detail-photo"
          src={activePhoto.url}
          alt={activePhoto.label || selected.name}
        />
        <p class="photo-caption">
          Photo #{activePhoto.id || ""}
          {activePhoto.cover ? "(COVER)" : ""}
        </p>
      {/if}
      
      {#if activePhoto}
        <div class="button-row">
          {#if !activePhoto.cover}
            <form method="POST" action="?/setCover">
              <input
                type="hidden"
                name="photoId"
                value={activePhoto.id}
              /><button class="btn-sm" type="submit">Set as Cover</button>
            </form>
          {/if}
          <ConfirmAction
            action="?/removePhoto"
            fields={{ photoId: activePhoto.id }}
            label="Remove Photo"
            title="Remove photo?"
            description="This permanently removes the selected photo."
            confirmLabel="Remove Photo"
          />
        </div>
      {/if}
    {:else}
      <div class="photo-empty">No photos yet</div>
    {/if}
    <div class="photo-strip">
        {#each selected.photos as photo}
          <button
            class={activePhoto?.id === photo.id
              ? "photo-thumbnail active"
              : "photo-thumbnail"}
            type="button"
            aria-label={`Show ${photo.label || "photo"}${photo.cover ? " (cover)" : ""}`}
            aria-pressed={activePhoto?.id === photo.id}
            onclick={() => (activePhotoId = photo.id)}
          >
            <img src={photo.url} alt="" />
          </button>
        {/each}
      </div>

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
