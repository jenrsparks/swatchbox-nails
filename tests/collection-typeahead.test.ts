// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import CollectionTypeahead from '../src/lib/components/CollectionTypeahead.svelte';

afterEach(cleanup);

describe('collection typeahead', () => {
  it('selects and clears a single Collection', async () => {
    render(CollectionTypeahead, {
      options: [{ id: 1, name: 'Coastal' }, { id: 2, name: 'Spring' }],
      selectedId: null
    });
    const input = screen.getByRole('combobox');
    await fireEvent.focus(input);
    await fireEvent.input(input, { target: { value: 'Coastal' } });
    await fireEvent.keyDown(input, { key: 'Enter' });

    expect(document.querySelector<HTMLInputElement>('input[name="collectionId"]')?.value).toBe('1');
    await fireEvent.click(screen.getByRole('button', { name: 'Clear Coastal' }));
    expect(document.querySelector<HTMLInputElement>('input[name="collectionId"]')?.value).toBe('');
  });
});
