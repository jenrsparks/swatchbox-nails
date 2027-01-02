<script lang="ts">
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  let theme = $state('light');

  function toggleTheme() {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.mode = theme;
    localStorage.setItem('swatchbox-theme', theme);
  }

  $effect(() => {
    const saved = localStorage.getItem('swatchbox-theme');
    theme = saved === 'light' || saved === 'dark'
      ? saved
      : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.dataset.mode = theme;
  });
</script>

<svelte:head>
  <title>Sign in · SwatchBox</title>
  <meta name="description" content="Shared household nail polish catalog" />
</svelte:head>

<main class="login-page">
  <section class="card login-card">
    <header class="login-head">
      <a class="brand-mark" href="/login" aria-label="SwatchBox home">◈ <strong>SwatchBox</strong></a>
      <button class="quiet" type="button" aria-label="Toggle light or dark theme" onclick={toggleTheme}>
        {theme === 'dark' ? '☼ Light' : '☾ Dark'}
      </button>
    </header>
    <h1>Sign in</h1>
    <p class="text-surface-600-400 text-sm">Shared household nail polish catalog.</p>
    {#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}
    {#if !data.hasAccounts}
      <p class="banner warning">No administrator account exists yet. Run <code>npm run admin -- bootstrap</code> on the server to create one.</p>
    {/if}
    <form method="POST" action={`?/login${data.next !== '/' ? `&next=${encodeURIComponent(data.next)}` : ''}`}>
      <label for="username">Username</label>
      <input id="username" name="username" autocomplete="username" required />
      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required />
      <button class="btn preset-filled-primary-500 primary w-full mt-2)" type="submit">Sign in</button>
    </form>
    <p class="text-surface-600-400 text-sm">Sessions expire after 30 days of inactivity. Sign out when finished on a shared device.</p>
  </section>
</main>
