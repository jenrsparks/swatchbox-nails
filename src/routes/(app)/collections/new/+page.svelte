<script lang="ts">
  import type { PageProps } from './$types';
  import PolishPicker from '$lib/components/PolishPicker.svelte';
  let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Add Collection · SwatchBox</title></svelte:head>
{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

<section class="form-page">
  <h1>Add Collection</h1>
  <form method="POST" action="?/saveCollection" enctype="multipart/form-data" class="panel form-stack">
    <label>Collection Name * <input required name="name" maxlength="200" /></label>
    <label>Description <textarea name="description" rows="4"></textarea></label>
    <label>Link <input name="link" type="url" placeholder="https://" maxlength="2000" /></label>
    <label>Picture <input name="image" type="file" accept="image/*,.heic,.heif" /></label>
    <fieldset>
      <legend>Polishes</legend>
      <PolishPicker options={data.polishes} selected={[]} />
    </fieldset>
    <div class="button-row">
      <a class="button" href="/collections">Cancel</a>
      <button class="button primary" type="submit">Save Collection</button>
    </div>
  </form>
</section>
