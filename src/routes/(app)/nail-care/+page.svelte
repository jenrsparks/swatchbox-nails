<script lang="ts">
  import ProductList from '$lib/components/ProductList.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<ProductList {data} />
