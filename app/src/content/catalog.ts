// The curated catalog of computer-science areas, paths and steps, with the sources behind what is said about them. It is long,
// so it is loaded only when a student asks to see it. What is needed before that (names, first steps) is in catalog-index.ts,
// which `npm run catalog` writes from catalog.json.

export interface Source { t: string; url: string; org: string; checked: string }
export interface Said { text: string; sources: Source[] }
export interface CatalogStep { n: string; what: string; why: string; how: string; days: number; days_note: string; videos: { t: string; url: string }[]; reads?: { t: string; url: string; org: string }[] }
export interface CatalogPath { id: string; n: string; for: string; steps: CatalogStep[]; proven: Said | null; now: Said | null; ahead: Said | null }
export interface CatalogArea { id: string; n: string; cs2023: string[]; what: string; paths: CatalogPath[]; sources: Source[] }
export interface Catalog { version: string; areas: CatalogArea[] }

let got: Promise<Catalog> | undefined;
export const loadCatalog = (): Promise<Catalog> =>
  (got ??= import('./catalog.json').then(
    (m) => m.default as unknown as Catalog,
    (e) => {
      got = undefined; // a failed load is tried again the next time
      throw e;
    },
  ));
