// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import FilterMenu from '../src/lib/components/FilterMenu.svelte';

afterEach(cleanup);

it('submits each selected value and clears the category', async () => {
  const onChange = vi.fn();
  const form = document.createElement('form');
  form.id = 'inventory-filter-form';
  document.body.append(form);
  render(FilterMenu, {
    target: form,
    props: { category: 'brand', label: 'Brand', items: ['One', 'Two'], selected: [], formId: 'inventory-filter-form', onChange }
  });
  await fireEvent.click(screen.getByRole('button', { name: 'Brand' }));
  await fireEvent.click(await screen.findByRole('checkbox', { name: 'One' }));
  await fireEvent.click(screen.getByRole('checkbox', { name: 'Two' }));
  expect(new FormData(form).getAll('brand')).toEqual(['One', 'Two']);
  expect(onChange).toHaveBeenCalledTimes(2);

  await fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  expect(new FormData(form).getAll('brand')).toEqual([]);
  expect(onChange).toHaveBeenCalledTimes(3);
  form.remove();
});
