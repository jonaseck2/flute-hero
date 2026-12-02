// Vite replaces import.meta.env.PROD at build time. The project does not load vite/client types.
interface ImportMeta {
  readonly env: { readonly PROD: boolean };
}
