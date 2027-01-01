<script lang="ts">
  import ProductDetail from '$lib/components/ProductDetail.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<ProductDetail {data} />
