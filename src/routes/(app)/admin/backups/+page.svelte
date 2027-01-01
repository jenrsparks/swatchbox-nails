<script lang="ts">
  import { getContext } from 'svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  const openAdminPrompt = getContext<() => void>('openAdminPrompt');
</script>

<svelte:head><title>Backup &amp; Restore · SwatchBox</title></svelte:head>
{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

<h1>Backup &amp; Restore</h1>
{#if !data.user.adminMode}
  <p class="banner warning">Admin Mode is off. Backup and restore actions are locked.
    {#if data.user.role === 'admin'}<button class="btn-sm" type="button" onclick={openAdminPrompt}>Enable Admin Mode</button>{/if}
  </p>
{/if}

<section class="panel">
  <h2>Daily Backups</h2>
  <p>Scheduled daily at 2:00 a.m. server-local time. The 3 most recent verified archives are retained.</p>
  <form method="POST" action="?/backupNow">
    <button class="button" type="submit" disabled={!data.user.adminMode}>Run Backup Now</button>
  </form>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Archive</th><th>Size</th><th>Status</th><th>Download</th></tr></thead>
      <tbody>
        {#each data.backups as backup}
          <tr>
            <td class="mono">{backup.name}</td>
            <td>{(backup.size / 1024 / 1024).toFixed(2)} MB</td>
            <td>Verified</td>
            <td><a class="btn-sm" href={`/admin/backups/${encodeURIComponent(backup.name)}`} download={backup.name}>Download</a></td>
          </tr>
        {:else}
          <tr><td colspan="4">No successful backups yet.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<section class="panel">
  <h2>Restore from Backup</h2>
  <p class="banner warning">A restore replaces the live database and photos. The app must be stopped before restoring.</p>
  <ol>
    <li>Download or copy the selected <code>.tar.gz</code> archive to the configured backup mount.</li>
    <li>Stop the app and confirm a backup of the current data exists.</li>
    <li>Run the offline restore command and explicitly confirm the replacement.</li>
  </ol>
  <p><code>docker compose down</code></p>
  <p><code>cp <mark class="mark">[downloaded tar.gz file]</mark> <mark class="mark">[mounted path for /backups]</mark></code><span class="muted ml-2"> (Replace placeholders appropriately)</span></p>
  <p><code>docker compose run --rm -e RESTORE_CONFIRM=YES swatchbox npm run restore -- /backups/swatchbox-backup-....tar.gz</code></p>
  <p><code>docker compose up -d</code></p>
</section>
