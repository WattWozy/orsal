export type ProductFamily = "Vallas" | "Puertas";

export type Values = Record<string, number>;

export type SegKind = "pilar" | "hoja" | "holgura" | "suelo";
export type Seg = { label: string; mm: number | null; kind: SegKind };
export type Strip = { title: string; segs: Seg[] };

export interface Field {
  key: string;
  label: string;
  hint?: string;
}

export interface OutputField {
  key: string;
  label: string;
  unit: string;
  main?: boolean;
}

export interface StripSegment {
  label: string;
  length: number;
  kind: "post" | "panel" | "gap";
}

export interface StripData {
  title: string;
  totalLength: number;
  segments: StripSegment[];
}

export interface ProductDefinition {
  id: string;
  family: ProductFamily;
  label: string;
  client: Field[];
  margins: Field[];
  defaults: Values;
  checks: string[];
  outputs: OutputField[];
  compute: (values: Values) => Values;
  strips: (values: Values, outputs: Values) => Strip[]; // Uses exact legacy Strip type
  catalog?: CatalogLink;
}

/* ---------- Catalogue link: plano product ↔ Excel RECETAS ---------- */

/** User's catalogue choices for one plano product. */
export interface Selections {
  color: string;
  variant: string | null;
  /** slot id → article key; missing or "" = automatic choice. */
  articles: Record<string, string>;
  /** Ids of the optional add-ons switched on (see CatalogLink.extras). */
  extras?: string[];
  /** Recipe line id → manual changes to the computed line. */
  overrides?: Record<string, LineOverride>;
  /** Lines added by hand. */
  custom?: CustomLine[];
}

export interface LineOverride {
  quantity?: number;
  unitCost?: number;
  removed?: boolean;
}

export interface CustomLine {
  id: string;
  label: string;
  /** Catalogue article it was picked from, if any. */
  articleKey?: string;
  unit: string;
  quantity: number;
  unitCost: number;
}

/** Recipe measures, in metres / units, as the Excel's MEDIDAS understand them. */
export interface RecipeGeometry {
  length: number;
  height: number;
  spans: number;
  posts: number;
  corners: number;
}

/** A component the user picks from the catalogue. */
export interface CatalogSlot {
  id: string;
  label: string;
  /** Role in RECETAS this slot supplies. */
  recipeRole: string;
  /** Roles offered in the dropdown (recipeRole first). */
  candidates: string[];
  /** Plano inputs fixed by the chosen article's section (see sections.ts). */
  drives?: { key: string; dim: "width" | "depth" }[];
  /** Minimum article size, in mm, for the article to fit. */
  need?: (v: Values, o: Values) => number;
  needLabel?: string;
}

/** Exact quantity for a recipe line (by Nº), measured on the plano. */
export type ExactLines = Record<
  number,
  { quantity: (v: Values, o: Values) => number; note: string }
>;

/** Another RECETAS product sold along the same line (e.g. antiescalada). */
export interface CatalogExtra {
  id: string;
  label: string;
  product: string;
  exact?: ExactLines;
  /** Recipe role → role to use instead, given the role chosen in each slot. */
  swapRoles?: (chosen: Record<string, string | undefined>) => Record<string, string>;
}

/**
 * A component measured on the plano and priced from the catalogue, for
 * products with no RECETAS in the Excel yet.
 */
export interface PlanoLine {
  id: string;
  label: string;
  /** Catalogue role used to price it; none = no article exists yet. */
  role?: string;
  unit: string;
  quantity: (v: Values, o: Values) => number;
  note?: string;
}

export interface CatalogLink {
  /** Product name exactly as in RECETAS; omit if the Excel has no recipe. */
  product?: string;
  /** Lines measured on the plano (used when there is no RECETAS product). */
  lines?: PlanoLine[];
  /** Colours/variants offered; defaults to the generated catalogue's. */
  options?: { colors: string[]; variants: string[] };
  slots: CatalogSlot[];
  geometry: (v: Values, o: Values) => RecipeGeometry;
  /** Recipe lines (by Nº) whose quantity the plano knows exactly. */
  exact?: ExactLines;
  extras?: CatalogExtra[];
}
