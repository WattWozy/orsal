import type {
  CatalogExtra,
  CatalogLink,
  ProductDefinition,
  Field,
  OutputField,
  Strip,
  Values,
} from "@/domain/models/product";
import { RULES } from "@/domain/recipes/model";

const flexCompute = (v: Values): Values => {
  const vanos = Math.max(1, Math.ceil(v.L / v.dmax));
  const lm = v.L + 2 * v.rem;
  const nr = Math.ceil(lm / v.roll);
  return {
    hm: v.H - v.s,
    lm,
    nr,
    sob: nr * v.roll - lm,
    v: vanos,
    pi: vanos - 1,
    pt: vanos + 1,
    sep: v.L / vanos,
    hpo: v.H + v.e,
    al: v.hil * v.L,
  };
};

const flexStrips = (v: Values, o: Values): Strip[] => [
  {
    title: "Malla en horizontal (esquema, no a escala)",
    segs: [
      { label: "Remate", mm: v.rem, kind: "holgura" },
      { label: "Tramo", mm: v.L, kind: "hoja" },
      { label: "Remate", mm: v.rem, kind: "holgura" },
    ],
  },
  {
    title: "Alturas de arriba abajo (esquema, no a escala)",
    segs: [
      { label: "Malla", mm: o.hm, kind: "hoja" },
      { label: "Sep. suelo", mm: v.s, kind: "holgura" },
      { label: "Anclaje poste", mm: v.e, kind: "suelo" },
    ],
  },
];

const flexClient: Field[] = [
  { key: "L", label: "Longitud total del tramo" },
  { key: "H", label: "Altura total visible" },
];

const flexMargins: Field[] = [
  { key: "s", label: "Separación al suelo" },
  { key: "rem", label: "Sobrante de malla por extremo" },
  { key: "dmax", label: "Separación máxima entre postes" },
  { key: "roll", label: "Longitud del rollo" },
  { key: "hil", label: "Nº de hilos tensores", hint: "ud" },
  { key: "e", label: "Anclaje del poste" },
];

const flexOutputs: OutputField[] = [
  { key: "hm", label: "Altura de malla", unit: "mm", main: true },
  { key: "lm", label: "Longitud de malla necesaria", unit: "mm", main: true },
  { key: "nr", label: "Nº de rollos", unit: "ud" },
  { key: "sob", label: "Sobrante de malla", unit: "mm" },
  { key: "v", label: "Nº de vanos", unit: "ud" },
  { key: "pi", label: "Postes intermedios", unit: "ud" },
  { key: "pt", label: "Postes totales (con extremos)", unit: "ud" },
  { key: "sep", label: "Separación real entre ejes", unit: "mm" },
  { key: "hpo", label: "Largo total del poste", unit: "mm" },
  { key: "al", label: "Alambre tensor total", unit: "mm" },
];

const flexDefaults: Values = { L: 25000, H: 1500, s: 50, rem: 300, dmax: 3000, roll: 25000, hil: 3, e: 600 };

/* ---------- Catalogue (Excel RECETAS) ---------- */

/** Accessories sold per metre along any fence line. */
export const FENCE_EXTRAS: Record<string, CatalogExtra> = {
  desmontaje: {
    id: "desmontaje",
    label: "Desmontaje y retirada de vallado",
    product: "Desmontaje y retirada de vallado",
  },
  tela: { id: "tela", label: "Tela de ocultación", product: "Tela de ocultación" },
};

const KG_PER_M_WIRE = RULES.get("kg de alambre por m de hilo") ?? 0.045;

const simpleTorsionCatalog: CatalogLink = {
  product: "Cercado Metálico S/T",
  slots: [
    {
      id: "malla",
      label: "Malla",
      recipeRole: "MALLA ST",
      // 50/16 is the same recipe with a heavier mesh (galva only).
      candidates: ["MALLA ST", "MALLA ST 50/16"],
      need: (_v, o) => o.hm,
      needLabel: "altura de malla",
    },
    {
      id: "poste",
      label: "Poste",
      recipeRole: "POSTE 50",
      candidates: ["POSTE 50", "POSTE 80"],
      need: (v) => v.H + v.e,
      needLabel: "largo total del poste",
    },
  ],
  geometry: (v, o) => ({
    length: v.L / 1000,
    height: v.H / 1000,
    spans: o.v,
    posts: o.pt,
    corners: 0,
  }),
  exact: {
    1: {
      quantity: (_v, o) => o.lm / 1000,
      note: "Largo del tramo + sobrante en cada extremo.",
    },
    5: {
      quantity: (v) => (v.L / 1000) * v.hil * KG_PER_M_WIRE,
      note: "Largo × nº de hilos tensores del plano × kg por m de hilo.",
    },
    6: {
      quantity: (v) => 2 * v.hil,
      note: "2 extremos × nº de hilos tensores del plano.",
    },
  },
  extras: [
    {
      id: "antiescalada",
      label: "Suplemento antiescalada",
      product: "Suplemento Antiescalada Cercado S/T",
      // Bayonets fit the post diameter.
      swapRoles: (chosen): Record<string, string> =>
        chosen.poste === "POSTE 80" ? { "BAYONETA LUX-50 0,30": "BAYONETA LUX-80 0,30" } : {},
    },
    FENCE_EXTRAS.tela,
    FENCE_EXTRAS.desmontaje,
  ],
};

function flexProductDefinition(
  id: string,
  label: string,
  catalog?: CatalogLink
): ProductDefinition {
  return {
    id,
    family: "Vallas",
    label,
    client: flexClient,
    margins: flexMargins,
    defaults: flexDefaults,
    compute: flexCompute,
    outputs: flexOutputs,
    checks: ["hm", "lm", "v"],
    strips: flexStrips,
    ...(catalog ? { catalog } : {}),
  };
}

export const vallasFlexiblesDefinitions: ProductDefinition[] = [
  flexProductDefinition("simple-torsion", "Simple torsión", simpleTorsionCatalog),
  // No recipe in the Excel yet for these:
  flexProductDefinition("triple-torsion", "Triple torsión"),
  flexProductDefinition("anudada", "Anudada"),
  flexProductDefinition("otro", "Otra no rígida"),
];