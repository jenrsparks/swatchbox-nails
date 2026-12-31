// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import TaxonomyTag from '../src/lib/components/TaxonomyTag.svelte';

afterEach(cleanup);

it('shows a removable chip and opens an editable rename form on demand', async () => {
  render(TaxonomyTag, { id: 12, name: 'glitter' });
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByRole('button', { name: 'Delete glitter' })).toBeTruthy();

  await fireEvent.click(screen.getByRole('button', { name: 'Rename glitter' }));
  const input = screen.getByRole('textbox', { name: 'Rename glitter' });
  await waitFor(() => expect(document.activeElement).toBe(input));
  const form = input.closest('form');
  expect(form?.getAttribute('action')).toBe('?/renameTag');
  expect(form && new FormData(form).get('id')).toBe('12');
  expect(form && new FormData(form).get('name')).toBe('glitter');

  await fireEvent.keyDown(input, { key: 'Escape' });
  expect(screen.queryByRole('textbox')).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename glitter' })));
});
