<script lang="ts">
  import ProductForm from '$lib/components/ProductForm.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
</script>

<ProductForm type={data.selected.type} {...data} message={form?.message} />
