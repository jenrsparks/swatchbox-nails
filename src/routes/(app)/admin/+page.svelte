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

<svelte:head><title>User Administration · SwatchBox</title></svelte:head>
{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

<h1>User Administration</h1>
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
