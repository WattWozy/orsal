import generated from "@/data/generated.json";

/* Typed view of the Excel model exported by scripts/generate-catalog.mjs. */

export interface Role {
  name: string;
  unit: string;
  pickBy: string;
  /** "Según la línea" = follows the line's colour; otherwise a fixed colour. */
  color: string;
  description: string | null;
}

export interface Article {
  key: string;
  name: string;
  role: string;
  color: string;
  /** Length/height in metres, or null when the article has no size ("Todos"). */
  size: number | null;
  useUnit: string | null;
  unitCost: number | null;
  supplier: string | null;
}

export interface Recipe {
  product: string;
  index: number;
  role: string;
  per: string;
  quantity: number;
  rule: string;
  onlyWithVariant: string | null;
  notes: string | null;
}

export interface HeightRow {
  height: number;
  postLength: number;
  strutLength: number;
  wires: number;
}

interface GeneratedModel {
  parameters: { name: string; value: number }[];
  heights: HeightRow[];
  roles: Role[];
  rules: { name: string; value: number }[];
  articles: Article[];
  recipes: Recipe[];
}

interface GeneratedFile {
  pricing: { laborRate: number; margin: number };
  families: { products: { name: string; options?: { colors?: string[]; variants?: string[] } }[] }[];
  model: GeneratedModel;
}

const data = generated as unknown as GeneratedFile;
const model = data.model;

export const MARGIN = data.pricing.margin;
export const LABOR_ROLE = "MANO DE OBRA";

export const PARAM = Object.fromEntries(model.parameters.map((p) => [p.name, p.value])) as Record<
  string,
  number
>;
export const HEIGHTS = [...model.heights].sort((a, b) => a.height - b.height);
export const ROLES = new Map(model.roles.map((r) => [r.name, r]));
export const RULES = new Map(model.rules.map((r) => [r.name, r.value]));
export const ARTICLES = model.articles;

export const recipesFor = (product: string): Recipe[] =>
  model.recipes.filter((r) => r.product === product).sort((a, b) => a.index - b.index);

/** Colours and variants offered for a product (from the generated catalogue). */
export function productOptions(product: string): { colors: string[]; variants: string[] } {
  const p = data.families.flatMap((f) => f.products).find((x) => x.name === product);
  return { colors: p?.options?.colors ?? [], variants: p?.options?.variants ?? [] };
}

/** Colour an article must have to fill `role` on a line of colour `lineColor`. */
export const articleColor = (role: Role, lineColor: string) =>
  role.color === "Según la línea" ? lineColor : role.color;
