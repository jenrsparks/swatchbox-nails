<script lang="ts">
  import { invalidateAll } from '$app/navigation';

  interface Props {
    polishId: number;
    value: number | null;
    label: string;
    readonly?: boolean;
    size?: 'sm' | 'lg';
    color?: string;
    showClear?: boolean;
  }

  let { polishId, value, label, readonly = false, size = 'sm', color = '#d97706', showClear = false }: Props = $props();
  let preview = $state<number | null>(null);
  let saving = $state(false);
  let error = $state('');
  const id = $props.id();
  const display = $derived(preview ?? value ?? 0);
  const rated = $derived(display > 0);

  async function save(next: number) {
    if (saving || readonly || next === (value ?? 0)) return;
    saving = true;
    error = '';
    const body = new FormData();
    body.set('polishId', String(polishId));
    if (next) body.set('value', String(next));
    try {
      const response = await fetch(next ? '/?/saveRating' : '/?/clearRating', {
        method: 'POST',
        headers: { accept: 'application/json', 'x-sveltekit-action': 'true' },
        body
      });
      if (!response.ok) throw new Error('Rating could not be saved.');
      await invalidateAll();
    } catch {
      error = 'Rating could not be saved. Please try again.';
    } finally {
      saving = false;
      preview = null;
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    let next: number;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(5, (value ?? 0) + 0.5);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(0, (value ?? 0) - 0.5);
    else if (event.key === 'Backspace' || event.key === 'Delete') next = 0;
    else return;
    event.preventDefault();
    void save(next);
  }
</script>

<div class="star-rating-wrap">
  <div class:star-rating-unrated={!rated} class="star-rating {size}" style:color={rated ? color : undefined}>
    {#if readonly}
      <span class="star-list" role="img" aria-label={`${label}: ${value?.toFixed(1) ?? 'not rated'}${value ? ' out of 5' : ''}`}>
        {#each [1, 2, 3, 4, 5] as star}
          <span class="star-unit">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <defs><linearGradient id={`${id}-${star}`}><stop offset={`${Math.max(0, Math.min(1, display - star + 1)) * 100}%`} stop-color="currentColor" /><stop offset={`${Math.max(0, Math.min(1, display - star + 1)) * 100}%`} stop-color="var(--color-surface-200-800)" /></linearGradient></defs>
              <path d="M12 2.2l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.09l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.2z" fill={`url(#${id}-${star})`} />
            </svg>
          </span>
        {/each}
      </span>
    {:else}
      <div class="star-list" role="slider" tabindex="0" aria-label={label} aria-valuemin="0" aria-valuemax="5" aria-valuenow={value ?? 0} aria-valuetext={value ? `${value.toFixed(1)} out of 5` : 'Not rated'} aria-disabled={saving} onkeydown={handleKeydown} onmouseleave={() => preview = null}>
        {#each [1, 2, 3, 4, 5] as star}
          <span class="star-unit">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <defs><linearGradient id={`${id}-${star}`}><stop offset={`${Math.max(0, Math.min(1, display - star + 1)) * 100}%`} stop-color="currentColor" /><stop offset={`${Math.max(0, Math.min(1, display - star + 1)) * 100}%`} stop-color="var(--color-surface-200-800)" /></linearGradient></defs>
              <path d="M12 2.2l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.09l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.2z" fill={`url(#${id}-${star})`} />
            </svg>
            <button class="star-hit left" type="button" tabindex="-1" aria-label={`Rate ${star - 0.5} stars`} disabled={saving} onmouseenter={() => preview = star - 0.5} onclick={() => save(star - 0.5)}></button>
            <button class="star-hit right" type="button" tabindex="-1" aria-label={`Rate ${star} stars`} disabled={saving} onmouseenter={() => preview = star} onclick={() => save(star)}></button>
          </span>
        {/each}
      </div>
    {/if}
    <span class="mono">{display ? display.toFixed(1) : '—'}</span>
    {#if showClear && !readonly}<button class="btn-sm" type="button" disabled={saving || !value} onclick={() => save(0)}>Clear</button>{/if}
  </div>
  {#if error}<p class="rating-error" role="alert">{error}</p>{/if}
</div>
