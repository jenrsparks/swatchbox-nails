<script lang="ts">
  import { Dialog, Portal } from '@skeletonlabs/skeleton-svelte';
  import { X } from '@lucide/svelte';

  interface Props {
    action: string;
    fields: Record<string, string | number>;
    label: string;
    title: string;
    description: string;
    confirmLabel: string;
    buttonClass?: string;
    ariaLabel?: string;
    disabled?: boolean;
    icon?: 'x';
  }

  let { action, fields, label, title, description, confirmLabel, buttonClass = 'btn-sm preset-tonal-error', ariaLabel, disabled = false, icon }: Props = $props();
</script>

<Dialog role="alertdialog">
  {#if icon === 'x'}
    <Dialog.Trigger class={`badge-icon preset-filled-error-500 ${buttonClass}`} aria-label={ariaLabel} {disabled}>
      <X size={12} strokeWidth={3} />
    </Dialog.Trigger>
  {:else}
    <Dialog.Trigger class={`btn ${buttonClass}`} aria-label={ariaLabel} {disabled}>{label}</Dialog.Trigger>
  {/if}
  <Portal>
    <Dialog.Backdrop class="dialog-backdrop" />
    <Dialog.Positioner class="dialog-positioner">
      <Dialog.Content class="card modal-box">
        <Dialog.Title class="dialog-title">{title}</Dialog.Title>
        <Dialog.Description>{description}</Dialog.Description>
        <div class="button-row">
          <Dialog.CloseTrigger class="btn button">Cancel</Dialog.CloseTrigger>
          <form method="POST" {action}>
            {#each Object.entries(fields) as [name, value]}<input type="hidden" {name} {value} />{/each}
            <button class="btn-base preset-tonal-error" type="submit">{confirmLabel}</button>
          </form>
        </div>
      </Dialog.Content>
    </Dialog.Positioner>
  </Portal>
</Dialog>
