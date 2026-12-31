<script lang="ts">
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
</script>

<svelte:head><title>Operational Logs · SwatchBox</title></svelte:head>
<h1>Operational Logs</h1>
<p class="muted">Structured completion entries. Passwords and personal-note text are excluded.</p>
{#each data.logs as entry}
  <pre class={`log-entry log-${entry.level}`}>{JSON.stringify(entry, null, 2)}</pre>
{:else}<p class="panel empty">No operation log entries yet.</p>{/each}
