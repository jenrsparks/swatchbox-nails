<script lang="ts">
  import { page } from '$app/state';
  import { Lock, QuestionMark, FileXCorner, Bug, UserRoundKey } from '@lucide/svelte';

  const Icon = $derived.by( () => {
    if(page.status == 401) {
      return UserRoundKey;
    } else if(page.status == 403) {
      return Lock;
    } else if(page.status == 404) {
      return FileXCorner;
    } else if(page.status <= 500) {
      return Bug;
    } else {
      return QuestionMark;
    }
  });

</script>

<svelte:head>
  <title>Error {page.status} · SwatchBox</title>
</svelte:head>

<section class="panel empty self-center text-center mb-6 mt-12" aria-live="polite">
  <div class="w-full flex self-center justify-center mb-2">
    <Icon class="size-9 mr-2"  />
    <h1>Error {page.status}</h1>
  </div>
  
  <div class="card preset-outlined-brand-100-900 m-8">
    {#if page.status === 401}
      Unauthorized.
    {:else if page.status === 403}
      Access denied; you are missing appropriate access rights.
    {:else if page.status === 404}
      Page not found.
      {:else if page.status === 500}
      Something went wrong on our side; please report the error to your administrator.
    {:else}
      Something went wrong.
    {/if}

  </div>
  <div class="button preset-outlined-primary-300-700">
    <a href="/">Return Home</a>
  </div>

</section>
