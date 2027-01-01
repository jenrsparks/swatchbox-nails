// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import PolishPicker from '../src/lib/components/PolishPicker.svelte';

afterEach(cleanup);

describe('polish picker', () => {
  it('adds and removes Polish pills', async () => {
    render(PolishPicker, {
      options: [
        { id: 1, name: 'Ocean', brand: 'Example' },
        { id: 2, name: 'Berry', brand: 'Example' }
      ],
      selected: []
    });
    const input = screen.getByRole('combobox');
    await fireEvent.focus(input);
    await fireEvent.input(input, { target: { value: 'Ocean' } });
    await fireEvent.keyDown(input, { key: 'Enter' });

    expect(screen.getByRole('button', { name: 'Remove Ocean' })).toBeTruthy();
    expect(document.querySelector<HTMLInputElement>('input[name="polishId"]')?.value).toBe('1');

    await fireEvent.click(screen.getByRole('button', { name: 'Remove Ocean' }));
    expect(document.querySelector('input[name="polishId"]')).toBeNull();
  });

  it('preloads selected Polishes and removes them with Backspace', async () => {
    render(PolishPicker, {
      options: [{ id: 1, name: 'Ocean', brand: 'Example' }],
      selected: [{ id: 1, name: 'Ocean', brand: 'Example' }]
    });
    await fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Backspace' });
    expect(document.querySelector('input[name="polishId"]')).toBeNull();
  });
});
