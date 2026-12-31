<script lang="ts">
  import FileUploader from '$lib/components/FileUploader.svelte';
  import StarRating from '$lib/components/StarRating.svelte';
  import ConfirmAction from '$lib/components/ConfirmAction.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  let activePhotoId = $state<number | null>(null);
  const cats = ['color', 'finish', 'effect'] as const;
  const selected = $derived(data.selected);
  const activePhoto = $derived(
    selected.photos.find((photo) => photo.id === activePhotoId) ??
      selected.photos.find((photo) => photo.cover) ??
      selected.photos[0]
  );

  function ratingColor(username: string, active: boolean): string {
    if (!active) return '#6b7280';
    if (username.toLocaleLowerCase() === 'mike') return '#2a6f7f';
    if (username.toLocaleLowerCase() === 'jen') return '#b56576';
    return '#6b7280';
  }
</script>

<svelte:head><title>{selected.name} · SwatchBox</title></svelte:head>

<a class="button back" href="/inventory">← Back to Inventory</a>
<section class="detail-grid">
  <div class="panel">
    <h2>Photos ({selected.photos.length})</h2>
    {#if selected.photos.length}
      {#if activePhoto}
        <img class="detail-photo" src={activePhoto.url} alt={activePhoto.label || selected.name} />
        <p class="photo-caption">{activePhoto.label || 'Photo'} {activePhoto.cover ? '(COVER)' : ''}</p>
      {/if}
      <div class="photo-strip">
        {#each selected.photos as photo}
          <button class={activePhoto?.id === photo.id ? 'photo-thumbnail active' : 'photo-thumbnail'} type="button"
            aria-label={`Show ${photo.label || 'photo'}${photo.cover ? ' (cover)' : ''}`} aria-pressed={activePhoto?.id === photo.id}
            onclick={() => (activePhotoId = photo.id)}>
            <img src={photo.url} alt="" />
          </button>
        {/each}
      </div>
      {#if activePhoto}
        <div class="button-row">
          {#if !activePhoto.cover}
            <form method="POST" action="?/setCover"><input type="hidden" name="photoId" value={activePhoto.id} /><button class="btn-sm" type="submit">Set as Cover</button></form>
          {/if}
          <ConfirmAction action="?/removePhoto" fields={{ photoId: activePhoto.id }} label="Remove Photo" title="Remove photo?" description="This permanently removes the selected photo." confirmLabel="Remove Photo" />
        </div>
      {/if}
    {:else}
      <div class="photo-empty">No photos yet</div>
    {/if}
    <FileUploader id={selected.id} idName="polishId" maxFiles={10} action="?/uploadPhoto" accept="image/*,.heic,.heif"
      message="Maximum 25 MB. Images are resized to 2048 px and stripped of metadata; the original is not retained." />
  </div>

  <div class="panel">
    <div class="detail-top">
      <div>
        <div class="tile-meta">
          <span class="preset-tonal badge">{selected.type}</span>
          {#if selected.collectionId}<span class="preset-tonal badge mono">#{selected.collectionId}</span>{/if}
        </div>
        <h1>{selected.name}</h1>
        <p class="tile-brand">{selected.brand}</p>
      </div>
      <div class="button-row">
        <a class="btn-sm" href={`/inventory/${selected.id}/edit`}>Edit</a>
        <ConfirmAction action="?/deletePolish" fields={{ id: selected.id }} label="Delete" title={`Delete #${selected.id} ${selected.name}?`}
          description="This permanently removes the polish, its photos and ratings. Its ID will not be reused." confirmLabel="Delete Permanently" />
      </div>
    </div>
    {#each cats as category}
      <p><strong>{category[0].toUpperCase() + category.slice(1)}:</strong>
        {#each selected.tags[category] as tag}<span class="preset-tonal badge">{tag}</span>{:else}—{/each}
      </p>
    {/each}
    <h2>Shared Notes</h2>
    <p>{selected.notes || 'No shared notes.'}</p>
    <hr />
    <h2>Attributed Ratings</h2>
    <div class="rating-row rating-own">
      <strong>{data.user.username} (you)</strong>
      <StarRating polishId={selected.id} value={selected.myRating} label={`Your rating for ${selected.name}`} size="lg" showClear />
    </div>
    {#each selected.ratings.filter((rating) => rating.userId !== data.user.id) as rating}
      <div class="rating-row">
        <span><strong>{rating.username}</strong><span class="preset-tonal badge">{rating.active ? 'Read-only' : 'Inactive'}</span></span>
        <StarRating polishId={selected.id} value={rating.value} label={`${rating.username}'s rating`} color={ratingColor(rating.username, rating.active)} readonly />
        {#if !rating.active && data.user.adminMode}
          <ConfirmAction action="?/deleteFormerRating" fields={{ polishId: selected.id, userId: rating.userId }} label="Delete Rating"
            title={`Delete ${rating.username}'s rating?`} description="This permanently removes the former user's rating for this polish." confirmLabel="Delete Rating" />
        {/if}
      </div>
    {/each}
    <section class="personal-note">
      <h2>Personal Note <span class="muted">(Private)</span></h2>
      <form method="POST" action="?/savePersonalNote">
        <input type="hidden" name="polishId" value={selected.id} />
        <textarea name="note" rows="4" placeholder="Private note only you can see">{selected.personalNote}</textarea>
        <button class="button primary" type="submit">Save Note</button>
      </form>
    </section>
  </div>
</section>
