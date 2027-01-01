<script lang="ts">
  import type { PageProps } from './$types';
  import PolishPicker from '$lib/components/PolishPicker.svelte';
  import FileUploader from '$lib/components/FileUploader.svelte';
  let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Edit {data.selected.name} · SwatchBox</title></svelte:head>
{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

<section class="form-page">
  <h1>Edit Collection #{data.selected.id}</h1>
  <form method="POST" action="?/saveCollection" enctype="multipart/form-data" class="panel form-stack">
    <input type="hidden" name="id" value={data.selected.id} />
    <label>Collection Name * <input required name="name" value={data.selected.name} maxlength="200" /></label>
    <label>Description <textarea name="description" rows="4">{data.selected.description}</textarea></label>
    <label>Link <input name="link" type="url" value={data.selected.link} placeholder="https://" maxlength="2000" /></label>
    {#if data.selected.imageUrl}
      <div class="panel">
        <strong>Current Picture</strong>
        <img class="detail-photo" src={data.selected.imageUrl} alt={`${data.selected.name} picture`} />
        <label><input type="checkbox" name="removeImage" value="true" /> Remove current picture</label>
      </div>
    {/if}
    <FileUploader
      id={data.selected.id}
      idName="collectionId"
      maxFiles={1}
      action="?/uploadCollectionImage"
      accept="image/*,.heic,.heif"
      message="Maximum 25 MB. Images are resized to 2048 px and stripped of metadata; the original is not retained."
    />
    <fieldset>
      <legend>Polishes</legend>
      <PolishPicker
        options={data.polishes}
        selected={data.selected.polishes.map((polish) => ({ id: polish.id, name: polish.name, brand: polish.brand }))}
      />
    </fieldset>
    <div class="button-row">
      <a class="button" href={`/collections/${data.selected.id}`}>Cancel</a>
      <button class="button primary" type="submit">Save Changes</button>
    </div>
  </form>
</section>
