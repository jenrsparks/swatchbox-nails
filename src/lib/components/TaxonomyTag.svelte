<script lang="ts">
  import { tick } from 'svelte';
  import ConfirmAction from './ConfirmAction.svelte';

  interface Props {
    id: number;
    name: string;
    disabled?: boolean;
  }

  let { id, name, disabled = false }: Props = $props();
  let editing = $state(false);
  let input = $state<HTMLInputElement>();
  let renameButton = $state<HTMLButtonElement>();

  async function startEditing() {
    editing = true;
    await tick();
    input?.focus();
    input?.select();
  }

  async function cancelEditing() {
    editing = false;
    await tick();
    renameButton?.focus();
  }
</script>

{#if editing}
  <form method="POST" action="?/renameTag" class="inline-form tag-edit">
    <input type="hidden" name="id" value={id} />
    <input bind:this={input} name="name" value={name} aria-label={`Rename ${name}`} required disabled={disabled} onkeydown={(event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        void cancelEditing();
      }
    }} />
    <button class="btn-sm" type="submit" disabled={disabled}>Save</button>
    <button class="btn-sm" type="button" onclick={cancelEditing}>Cancel</button>
  </form>
{:else}
  <span class="tag-chip">
    <button bind:this={renameButton} class="tag-rename" type="button" aria-label={`Rename ${name}`} title="Rename tag" onclick={startEditing} disabled={disabled}>{name}</button>
    <ConfirmAction action="?/deleteTag" fields={{ id }} label="×" ariaLabel={`Delete ${name}`} buttonClass="tag-delete" title={`Delete ${name}?`} description="This removes the tag from all associated polishes." confirmLabel="Delete Tag" disabled={disabled} />
  </span>
{/if}
