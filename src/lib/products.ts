export type ProductType = 'polish' | 'nail_care';

export const sections = {
  polish: { path: '/polishes', title: 'Polishes', singular: 'Polish', plural: 'polishes' },
  nail_care: { path: '/nail-care', title: 'Nail Care Products', singular: 'Nail Care Product', plural: 'nail care products' }
} as const;

export function productPath(product: { id: number; type: ProductType }): string {
  return `${sections[product.type].path}/${product.id}`;
}
