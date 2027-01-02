<script lang="ts">
  import { onMount, setContext } from 'svelte';
  import { Dialog, Portal } from '@skeletonlabs/skeleton-svelte';
  import type { LayoutProps } from './$types';

  let { data, children }: LayoutProps = $props();
  let drawerOpen = $state(false);
  let adminPromptOpen = $state(false);
  let adminPromptError = $state('');
  let adminPromptSaving = $state(false);
  let theme = $state<'light' | 'dark'>('light');

  setContext('openAdminPrompt', () => {
    adminPromptError = '';
    adminPromptOpen = true;
  });

  function toggleTheme() {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.mode = theme;
    localStorage.setItem('swatchbox-theme', theme);
  }

  async function enableAdmin(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    adminPromptSaving = true;
    adminPromptError = '';
    try {
      const response = await fetch('/admin-mode', {
        method: 'POST',
        headers: { accept: 'application/json', 'x-sveltekit-action': 'true' },
        body: new FormData(form)
      });
      if (!response.ok) {
        adminPromptError = 'Password check failed. Admin Mode remains off.';
        return;
      }
      adminPromptOpen = false;
      window.location.reload();
    } catch {
      adminPromptError = 'Could not verify the password. Admin Mode remains off.';
    } finally {
      adminPromptSaving = false;
    }
  }

  onMount(() => {
    const saved = localStorage.getItem('swatchbox-theme');
    theme =
      saved === 'light' || saved === 'dark'
        ? saved
        : matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    document.documentElement.dataset.mode = theme;
  });
</script>

<svelte:head><title>SwatchBox</title></svelte:head>
<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') {
      drawerOpen = false;
      adminPromptOpen = false;
    }
  }}
/>

<div class="app-frame">
  <aside class="sidebar-rail" aria-label="Primary Sidebar">
    <a class="sidebar-brand" href="/polishes"><span class="diamond">◈</span> <span>SwatchBox</span></a>

    <nav class="sidebar-nav" aria-label="Main Navigation">
      <a href="/polishes">Polishes</a>
      <a href="/nail-care">Nail Care Products</a>
      <a href="/collections">Collections</a>
      <a href="/brands">Brands</a>
      <a href="/taxonomy">Tags &amp; Types</a>
      {#if data.user.role === 'admin'}
        <div class="sidebar-facets"></div>
        {#if data.user.adminMode}
          <form method="POST" action="/admin-mode">
            <input type="hidden" name="action" value="disable" />
            <button type="submit" class="chip admin-badge on">Admin: ON</button>
          </form>
          <a href="/admin">User Administration</a>
          <a href="/admin/inventory-import">Bulk Import</a>
          <a href="/admin/logs">Operational Logs</a>
          <a href="/admin/backups">Backup &amp; Restore</a>
        {:else}
          <button type="button" class="chip admin-badge" onclick={() => { adminPromptError = ''; adminPromptOpen = true; }}>
            Admin: OFF
          </button>
        {/if}
      {/if}
    </nav>

    <div id="sidebar-facets-slot" class="sidebar-facets"></div>

    <div class="sidebar-footer">
      <div class="sidebar-meta">
        <button class="quiet" type="button" aria-label="Toggle light or dark theme" onclick={toggleTheme}>
          {theme === 'dark' ? '☼ Light' : '☾ Dark'}
        </button>
        <span class="user-pill">{data.user.username}</span>
      </div>
      <form method="POST" action="/login?/logout">
        <button class="btn btn-xs preset-filled-primary-500" type="submit">Sign Out</button>
      </form>
    </div>
  </aside>

  <div class="workspace-col">
    <header class="mobile-bar">
      <button
        class="icon-button"
        type="button"
        aria-label="Open Navigation Menu"
        aria-expanded={drawerOpen}
        onclick={() => (drawerOpen = true)}
      >
        ☰
      </button>
      <a class="sidebar-brand" href="/polishes"><span class="diamond">◈</span> <span>SwatchBox</span></a>
    </header>

    {#if drawerOpen}
      <button class="drawer-backdrop" aria-label="Close navigation" onclick={() => (drawerOpen = false)}></button>
      <div class="drawer" role="dialog" aria-modal="true" aria-label="Main Navigation">
        <div class="drawer-head">
          <span class="sidebar-brand"><span class="diamond">◈</span> <span>SwatchBox</span></span>
          <button class="drawer-close" type="button" aria-label="Close Menu" onclick={() => (drawerOpen = false)}>×</button>
        </div>
        <div class="sidebar-nav">
          <a href="/polishes" onclick={() => (drawerOpen = false)}>Polishes</a>
          <a href="/nail-care" onclick={() => (drawerOpen = false)}>Nail Care Products</a>
          <a href="/collections" onclick={() => (drawerOpen = false)}>Collections</a>
          <a href="/brands" onclick={() => (drawerOpen = false)}>Brands</a>
          <a href="/taxonomy" onclick={() => (drawerOpen = false)}>Tags &amp; Types</a>

          {#if data.user.role === 'admin'}
            <div class="sidebar-facets"></div>
            {#if data.user.adminMode}
              <form method="POST" action="/admin-mode">
                <input type="hidden" name="action" value="disable" />
                <button type="submit" class="chip admin-badge on" >Admin: ON</button>
              </form>
              <a href="/admin">User Administration</a>
              <a href="/admin/inventory-import">Bulk Import</a>
              <a href="/admin/logs">Operational Logs</a>
              <a href="/admin/backups">Backup &amp; Restore</a>
            {:else}
              <button type="button" class="chip admin-badge" onclick={() => { adminPromptError = ''; adminPromptOpen = true; }}>
                Admin: OFF
              </button>
            {/if}
          {/if}

        </div>
        <div id="mobile-facets-slot" class="sidebar-facets"></div>
        <footer>
          <div class="sidebar-meta">
            <button class="quiet" type="button" onclick={toggleTheme}>
              {theme === 'dark' ? '☼ Light' : '☾ Dark'}
            </button>
            <span>Signed in as <strong>{data.user.username}</strong>
            </span>
            <form method="POST" action="/login?/logout">
              <button class="btn btn-xs preset-filled-primary-500" type="submit">Sign Out</button>
            </form>
          </div>
        </footer>
      </div>
    {/if}

    <main class="app-body">
      {#if data.user.adminMode}
        <div class="admin-banner">
          <span><strong>ADMIN MODE ON</strong> — Account actions unlocked for this session.</span>
          <form method="POST" action="/admin-mode">
            <input type="hidden" name="action" value="disable" />
            <button class="quiet" type="submit">Turn Off</button>
          </form>
        </div>
      {/if}
      {@render children()}
    </main>
  </div>
</div>

<Dialog open={adminPromptOpen} onOpenChange={(details) => (adminPromptOpen = details.open)}>
  <Portal>
    <Dialog.Backdrop class="dialog-backdrop" />
    <Dialog.Positioner class="dialog-positioner">
      <Dialog.Content class="modal-box">
        <Dialog.Title class="dialog-title">Enable Admin Mode</Dialog.Title>
        <Dialog.Description class="muted">
          Re-enter your account password. Admin Mode applies only to this session.
        </Dialog.Description>
        {#if adminPromptError}<p class="banner danger" role="alert">{adminPromptError}</p>{/if}
        <form onsubmit={enableAdmin}>
          <input type="hidden" name="action" value="enable" />
          <label>
            Password
            <input type="password" name="password" autocomplete="current-password" required />
          </label>
          <div class="button-row">
            <Dialog.CloseTrigger class="btn preset-tonal">Cancel</Dialog.CloseTrigger>
            <button class="btn preset-filled-primary-500" type="submit" disabled={adminPromptSaving}>
              {adminPromptSaving ? 'Checking…' : 'Enable'}
            </button>
          </div>
        </form>
      </Dialog.Content>
    </Dialog.Positioner>
  </Portal>
</Dialog>
