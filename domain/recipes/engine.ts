import type {
  CatalogLink,
  CatalogSlot,
  ProductDefinition,
  RecipeGeometry,
  Selections,
  Values,
} from "@/domain/models/product";
import { evaluateProduct } from "@/domain/calculations/evaluateProduct";
import {
  ARTICLES,
  HEIGHTS,
  LABOR_ROLE,
  MARGIN,
  PARAM,
  ROLES,
  RULES,
  articleColor,
  productOptions,
  recipesFor,
  type Article,
} from "./model";
import { ROLE_SECTION_MM } from "./sections";

const EPS = 1e-6;

/* ------------------------------------------------------------ geometry */

interface FullGeometry extends RecipeGeometry {
  tensionPoints: number;
  bars: number;
  wires: number | null;
  postLength: number | null;
  strutLength: number | null;
}

/** Smallest ALTOS row covering `height` (m), or null if taller than the table. */
const heightRow = (height: number) => HEIGHTS.find((h) => h.height >= height - EPS) ?? null;

function fullGeometry(g: RecipeGeometry): FullGeometry {
  const row = heightRow(g.height);
  return {
    ...g,
    tensionPoints: (PARAM.EXTREMOS ?? 2) + g.corners,
    bars: Math.ceil(g.length / (PARAM.SEP_BARROTES ?? 0.12) - 1e-9),
    wires: row?.wires ?? null,
    postLength: row?.postLength ?? null,
    strutLength: row?.strutLength ?? null,
  };
}

// Same table as scripts/generate-catalog.mjs (Excel MEDIDAS).
const MEASURES: Record<string, (g: FullGeometry) => number | null> = {
  "m lineal": (g) => g.length,
  vano: (g) => g.spans,
  poste: (g) => g.posts,
  "punto de tensión": (g) => g.tensionPoints,
  esquina: (g) => g.corners,
  "m de hilo": (g) => (g.wires == null ? null : g.length * g.wires),
  "hilo en punto de tensión": (g) => (g.wires == null ? null : g.tensionPoints * g.wires),
  "m²": (g) => g.length * g.height,
  "m alto por vano": (g) => g.spans * g.height,
  ud: () => 1,
  "m alto": (g) => g.height,
  "perímetro": (g) => 2 * (g.length + g.height),
  barrote: (g) => g.bars,
  "m de barrote": (g) => g.bars * g.height,
};

// Required article size (m) per Excel «Elige artículo por»; null = no size.
const PICK_BY: Record<string, (g: FullGeometry) => number | null> = {
  "Alto de valla": (g) => g.height,
  "Largo de poste": (g) => g.postLength,
  "Largo de tornapuntas": (g) => g.strutLength,
  "Sin medida": () => null,
};

/* ------------------------------------------------------------ articles */

const bySize = (a: Article, b: Article) => (a.size ?? 0) - (b.size ?? 0);

function articlesFor(role: string, lineColor: string): Article[] {
  const r = ROLES.get(role);
  if (!r) return [];
  const color = articleColor(r, lineColor);
  return ARTICLES.filter((a) => a.role === role && a.color === color).sort(bySize);
}

/** Smallest article of `role` at least `size` m long (any article if size is null). */
function pickArticle(role: string, lineColor: string, size: number | null): Article | null {
  const list = articlesFor(role, lineColor);
  if (size == null) return list.find((a) => a.size == null) ?? list[0] ?? null;
  return list.find((a) => a.size != null && a.size >= size - EPS) ?? null;
}

/* --------------------------------------------------------------- slots */

export interface SlotOption {
  article: Article;
  /** null when the slot has no size requirement or the article has no size. */
  fits: boolean | null;
}

export interface ResolvedSlot {
  slot: CatalogSlot;
  options: SlotOption[];
  article: Article | null;
  auto: boolean;
  /** Required size in mm, if the slot has one. */
  need: number | null;
  fits: boolean | null;
  warning: string | null;
}

export interface CatalogResolution {
  /** Plano values with the inputs fixed by the chosen articles. */
  values: Values;
  slots: ResolvedSlot[];
  /** Plano input key → label of the slot that fixes it. */
  driven: Record<string, string>;
}

export function catalogOptions(link: CatalogLink): { colors: string[]; variants: string[] } {
  return link.options ?? (link.product ? productOptions(link.product) : { colors: [], variants: [] });
}

export function defaultSelections(product: ProductDefinition): Selections {
  const { colors, variants } = product.catalog
    ? catalogOptions(product.catalog)
    : { colors: [], variants: [] };
  return {
    color: colors.includes("VERDE") ? "VERDE" : (colors[0] ?? "Todos"),
    variant: variants[0] ?? null,
    articles: {},
    extras: [],
  };
}

const fmtMm = (mm: number) => `${Math.round(mm)} mm`;

/**
 * Resolves each catalogue slot to an article and applies the inputs the
 * article fixes (e.g. post width). Slots resolve in order, so a slot's `need`
 * sees the values fixed by earlier slots.
 */
export function resolveCatalog(
  product: ProductDefinition,
  values: Values,
  sel: Selections
): CatalogResolution {
  const link = product.catalog;
  const eff: Values = { ...values };
  const driven: Record<string, string> = {};
  if (!link) return { values: eff, slots: [], driven };

  const slots: ResolvedSlot[] = [];
  for (const slot of link.slots) {
    const o = evaluateProduct(product, eff).outputs;
    const rawNeed = slot.need?.(eff, o);
    const need = rawNeed != null && Number.isFinite(rawNeed) ? rawNeed : null;
    const fitsFn = (a: Article) =>
      need == null || a.size == null ? null : a.size * 1000 >= need - EPS;

    const options: SlotOption[] = slot.candidates.flatMap((role) =>
      articlesFor(role, sel.color).map((article) => ({ article, fits: fitsFn(article) }))
    );

    const chosenKey = sel.articles[slot.id];
    const manual = chosenKey ? options.find((x) => x.article.key === chosenKey) : undefined;
    const warnings: string[] = [];
    let article: Article | null;

    if (manual) {
      article = manual.article;
    } else {
      if (chosenKey) warnings.push("La pieza elegida no existe en este color: se usa la automática.");
      const own = options.filter((x) => x.article.role === slot.recipeRole);
      article =
        need == null
          ? (own[0]?.article ?? null)
          : (own.find((x) => x.fits)?.article ?? own[own.length - 1]?.article ?? null);
      if (!article) warnings.push(`No hay «${slot.recipeRole}» en ${sel.color} en el catálogo.`);
    }

    const fits = article ? fitsFn(article) : null;
    if (fits === false && need != null) {
      warnings.push(
        `Ningún artículo elegido alcanza: ${slot.needLabel ?? "se necesitan"} ${fmtMm(need)}, ` +
          `el artículo mide ${fmtMm((article!.size ?? 0) * 1000)}.`
      );
    }

    if (article && slot.drives) {
      const section = ROLE_SECTION_MM[article.role];
      if (!section) warnings.push(`Falta la sección de «${article.role}» en sections.ts.`);
      else
        for (const d of slot.drives) {
          eff[d.key] = section[d.dim];
          driven[d.key] = slot.label;
        }
    }

    slots.push({
      slot,
      options,
      article,
      auto: !manual,
      need,
      fits,
      warning: warnings.length ? warnings.join(" ") : null,
    });
  }

  return { values: eff, slots, driven };
}

/* -------------------------------------------------------------- recipe */

const lineStatus = (
  quantity: number | null,
  unitCost: number | null,
  article: Article | null
): LineStatus =>
  quantity == null
    ? "Sin medida"
    : unitCost == null
      ? article
        ? "Sin precio"
        : "No existe artículo"
      : "OK";

export type LineStatus = "OK" | "No existe artículo" | "Sin precio" | "Sin medida";

export interface RecipeLine {
  /** Unique within a recipe: "<group>#<index>", "plano#<id>" or "custom#<id>". */
  id: string;
  index: number;
  /** Label of the add-on this line belongs to; null for the main product. */
  group: string | null;
  role: string;
  article: Article | null;
  quantity: number | null;
  unit: string;
  unitCost: number | null;
  cost: number;
  /** "plano" = measured on the drawing; "receta" = Excel average; "manual" = added by hand. */
  source: "plano" | "receta" | "manual";
  status: LineStatus;
  note: string | null;
  /** Computed values, before manual overrides (null for manual lines). */
  defaultQuantity: number | null;
  defaultUnitCost: number | null;
  edited: { quantity: boolean; unitCost: boolean };
}

export interface RecipeResult {
  /** True when the Excel has no recipe: only plano components are priced. */
  partial: boolean;
  lines: RecipeLine[];
  /** Computed lines the user removed (to offer restoring them). */
  removed: RecipeLine[];
  materialCost: number;
  laborCost: number;
  laborHours: number;
  cost: number;
  salePrice: number;
  missing: string[];
}

/**
 * Bill of materials for one plano line: the Excel RECETAS for the linked
 * product, with counts taken from the drawing and the articles chosen in the
 * slots. Returns null if the product has no catalogue link or the plano is
 * not valid.
 */
export function deriveRecipe(
  product: ProductDefinition,
  resolution: CatalogResolution,
  sel: Selections
): RecipeResult | null {
  const link = product.catalog;
  if (!link) return null;
  const v = resolution.values;
  const { outputs: o, checksOk } = evaluateProduct(product, v);
  if (!checksOk) return null;

  const g = fullGeometry(link.geometry(v, o));
  const slotByRole = new Map(resolution.slots.map((s) => [s.slot.recipeRole, s]));

  const chosen = Object.fromEntries(resolution.slots.map((s) => [s.slot.id, s.article?.role]));
  const parts = [
    ...(link.product
      ? [{ product: link.product, exact: link.exact, group: null as string | null, swap: {} }]
      : []),
    ...(link.extras ?? [])
      .filter((x) => sel.extras?.includes(x.id))
      .map((x) => ({
        product: x.product,
        exact: x.exact,
        group: x.label,
        swap: x.swapRoles?.(chosen) ?? ({} as Record<string, string>),
      })),
  ];

  // Defaults only: overrides are applied below.
  const lines: Omit<RecipeLine, "defaultQuantity" | "defaultUnitCost" | "edited">[] = [];

  for (const pl of link.lines ?? []) {
    const quantity = pl.quantity(v, o);
    if (!Number.isFinite(quantity) || quantity === 0) continue;
    const slot = pl.role ? slotByRole.get(pl.role) : undefined;
    const article = slot ? slot.article : pl.role ? pickArticle(pl.role, sel.color, null) : null;
    const status: LineStatus = !article
      ? "No existe artículo"
      : article.unitCost == null
        ? "Sin precio"
        : "OK";
    lines.push({
      id: `plano#${pl.id}`,
      index: 0,
      group: null,
      role: article?.role ?? pl.label,
      article,
      quantity,
      unit: pl.unit,
      unitCost: article?.unitCost ?? null,
      cost: article?.unitCost != null ? quantity * article.unitCost : 0,
      source: "plano",
      status,
      note: pl.note ?? null,
    });
  }

  for (const part of parts) {
    for (const r of recipesFor(part.product)) {
      if (r.onlyWithVariant && r.onlyWithVariant !== sel.variant) continue;
      const roleName = (part.swap as Record<string, string>)[r.role] ?? r.role;
      const role = ROLES.get(roleName);
      if (!role) continue;

      const exact = part.exact?.[r.index];
      let quantity: number | null;
      if (exact) {
        quantity = exact.quantity(v, o);
      } else {
        const measure = MEASURES[r.per]?.(g) ?? null;
        quantity = measure == null ? null : measure * r.quantity * (RULES.get(r.rule) ?? 1);
      }

      if (quantity === 0) continue; // e.g. "por esquina" with no corners

      const slot = part.group ? undefined : slotByRole.get(roleName);
      const article = slot
        ? slot.article
        : (() => {
            const size = PICK_BY[role.pickBy]?.(g) ?? null;
            return pickArticle(roleName, sel.color, size);
          })();

      const status: LineStatus =
        quantity == null
          ? "Sin medida"
          : !article
            ? "No existe artículo"
            : article.unitCost == null
              ? "Sin precio"
              : "OK";
      const cost = quantity != null && article?.unitCost != null ? quantity * article.unitCost : 0;

      lines.push({
        id: `${part.group ?? ""}#${r.index}`,
        index: r.index,
        group: part.group,
        role: slot ? (article?.role ?? roleName) : roleName,
        article,
        quantity,
        unit: role.unit,
        unitCost: article?.unitCost ?? null,
        cost,
        source: exact ? "plano" : "receta",
        status,
        note: exact?.note ?? r.notes,
      });
    }
  }

  const computed: RecipeLine[] = lines.map((l) => {
    const ov = sel.overrides?.[l.id];
    const quantity = ov?.quantity ?? l.quantity;
    const unitCost = ov?.unitCost ?? l.unitCost;
    return {
      ...l,
      quantity,
      unitCost,
      cost: quantity != null && unitCost != null ? quantity * unitCost : 0,
      status: lineStatus(quantity, unitCost, l.article),
      defaultQuantity: l.quantity,
      defaultUnitCost: l.unitCost,
      edited: { quantity: ov?.quantity != null, unitCost: ov?.unitCost != null },
    };
  });

  const custom: RecipeLine[] = (sel.custom ?? []).map((c) => {
    const article = c.articleKey ? (ARTICLES.find((a) => a.key === c.articleKey) ?? null) : null;
    return {
      id: `custom#${c.id}`,
      index: 0,
      group: null,
      role: article?.role ?? c.label,
      article,
      quantity: c.quantity,
      unit: c.unit,
      unitCost: c.unitCost,
      cost: c.quantity * c.unitCost,
      source: "manual",
      status: "OK",
      note: null,
      defaultQuantity: null,
      defaultUnitCost: null,
      edited: { quantity: false, unitCost: false },
    };
  });

  const isRemoved = (l: RecipeLine) => sel.overrides?.[l.id]?.removed === true;
  const kept = [...computed.filter((l) => !isRemoved(l)), ...custom];

  const isLabor = (l: RecipeLine) => l.role === LABOR_ROLE;
  const sum = (ls: RecipeLine[], f: (l: RecipeLine) => number) => ls.reduce((s, l) => s + f(l), 0);
  const cost = sum(kept, (l) => l.cost);

  return {
    partial: !link.product,
    lines: kept,
    removed: computed.filter(isRemoved),
    materialCost: sum(kept.filter((l) => !isLabor(l)), (l) => l.cost),
    laborCost: sum(kept.filter(isLabor), (l) => l.cost),
    laborHours: sum(kept.filter(isLabor), (l) => l.quantity ?? 0),
    cost,
    salePrice: cost * (1 + MARGIN),
    missing: kept.filter((l) => l.status !== "OK").map((l) => `${l.role} (${l.status})`),
  };
}
