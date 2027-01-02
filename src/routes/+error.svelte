<!-- src/routes/+error.svelte -->
<script lang="ts">
  import { page } from '$app/state';
</script>

<main class="app-body">
  <section class="panel empty text-center" style="max-width: 32rem; margin: 4rem auto;">
    <h1>{page.status}</h1>
    <p>
      {page.status === 403
        ? "You don't have permission to view this page."
        : page.error?.message || 'The page could not be displayed.'}
    </p>
    <a class="btn preset-filled-primary-500" href="/">Back to dashboard</a>
  </section>
</main>
