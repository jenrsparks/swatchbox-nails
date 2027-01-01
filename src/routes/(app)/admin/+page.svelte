<script lang="ts">
  import ConfirmAction from '$lib/components/ConfirmAction.svelte';
  import { getContext } from 'svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  const openAdminPrompt = getContext<() => void>('openAdminPrompt');

  function isLastActiveAdmin(account: { role: string; active: boolean }): boolean {
    return account.role === 'admin' && account.active &&
      data.accounts.filter((candidate) => candidate.role === 'admin' && candidate.active).length <= 1;
  }
</script>

<svelte:head><title>Admin &amp; Users · SwatchBox</title></svelte:head>
{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

<h1>Admin &amp; Users</h1>
{#if !data.user.adminMode}
  <p class="banner warning">Admin Mode is off. Account actions are locked.
    {#if data.user.role === 'admin'}<button class="btn-sm" type="button" onclick={openAdminPrompt}>Enable Admin Mode</button>{/if}
  </p>
{/if}
<section class="panel">
  <h2>Household Accounts</h2>
  {#if data.user.adminMode}
    <form method="POST" action="?/createAccount" class="inline-form">
      <input name="username" placeholder="Username" required />
      <input type="password" name="password" placeholder="Initial password (12+ characters)" minlength="12" required />
      <select name="role"><option value="member">Member</option><option value="admin">Administrator</option></select>
      <button class="button primary" type="submit">Create Account</button>
    </form>
  {/if}
  <div class="table-wrap">
    <table>
      <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Reset password</th><th>Deactivate</th></tr></thead>
      <tbody>
        {#each data.accounts as account}
          <tr>
            <td>{account.username}</td><td>{account.role}</td><td>{account.active ? 'Active' : 'Inactive'}</td>
            <td><form method="POST" action="?/resetPassword" class="inline-form"><input type="hidden" name="userId" value={account.id} /><input type="password" name="password" placeholder="New password (12+)" minlength="12" required disabled={!data.user.adminMode} /><button class="btn-sm" type="submit" disabled={!data.user.adminMode}>Reset</button></form></td>
            <td><ConfirmAction action="?/deactivateAccount" fields={{ userId: account.id }} label="Deactivate" title={`Deactivate ${account.username}?`}
              description="Their ratings remain attributed to this identity." confirmLabel="Deactivate" disabled={!data.user.adminMode || !account.active || isLastActiveAdmin(account)} /></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>
<section class="panel">
  <h2>Daily Backups</h2>
  <p>Scheduled daily at 2:00 a.m. server-local time. Keep the 3 most recent verified archives in the separate backup mount.</p>
  <p class="muted">Daily backups run at the configured server-local time. Manual verified backups and three-archive retention are also available.</p>
  <form method="POST" action="?/backupNow"><button class="button" type="submit" disabled={!data.user.adminMode}>Run Backup Now</button></form>
  <div class="table-wrap">
    <table><thead><tr><th>Archive</th><th>Size</th><th>Status</th></tr></thead><tbody>
      {#each data.backups as backup}<tr><td class="mono">{backup.name}</td><td>{(backup.size / 1024 / 1024).toFixed(2)} MB</td><td>Verified</td></tr>
      {:else}<tr><td colspan="3">No successful backups yet.</td></tr>{/each}
    </tbody></table>
  </div>
</section>
<section class="panel">
  <h2>Inventory Import</h2>
  <p>Upload a CSV to add inventory records individually. Each row is processed independently, and collection names are created when needed.</p>
  <a class="button" href="/admin/inventory-import" aria-disabled={!data.user.adminMode}>Bulk Import Inventory</a>
</section>
