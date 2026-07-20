export type GraphSelection =
  | { readonly kind: 'character', readonly key: string }
  | { readonly kind: 'relationship', readonly key: string }
