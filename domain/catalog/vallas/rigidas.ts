import { FENCE_EXTRAS } from "./flexibles";
import type {
  CatalogLink,
  CatalogSlot,
  ProductDefinition,
  Values,
  Field,
  OutputField,
  Strip,
} from "@/domain/models/product";

const rigidCompute =
  (framed: boolean) =>
  (v: Values): Values => {
    const den = v.wmax + 2 * v.h + v.p;
    const nRaw = Math.ceil((v.L - v.p) / den);
    const n = Number.isFinite(nRaw) ? Math.max(1, nRaw) : NaN;
    const pitch = (v.L - v.p) / n;
    const vano = pitch - v.p;
    const wp = vano - 2 * v.h;
    const hp = v.H - v.s;
    const o: Values = { n, np: n + 1, pitch, vano, wp, hp, hpo: v.H + v.e };
    if (framed) {
      o.wi = wp - 2 * v.mv;
      o.hi = hp - 2 * v.mh;
    }
    return o;
  };

const rigidStrips =
  (framed: boolean) =>
  (v: Values, o: Values): Strip[] => [
    {
      title: "Holguras en horizontal (esquema, no a escala)",
      segs: [
        { label: "Poste", mm: v.p, kind: "pilar" },
        { label: "Holgura", mm: v.h, kind: "holgura" },
        { label: framed ? "Panel enmarcado" : "Panel", mm: o.wp, kind: "hoja" },
        { label: "Holgura", mm: v.h, kind: "holgura" },
        { label: "Poste", mm: v.p, kind: "pilar" },
      ],
    },
    {
      title: "Alturas de arriba abajo (esquema, no a escala)",
      segs: [
        { label: "Panel", mm: o.hp, kind: "hoja" },
        { label: "Sep. suelo", mm: v.s, kind: "holgura" },
        { label: "Anclaje poste", mm: v.e, kind: "suelo" },
      ],
    },
  ];

const rigidOutputs = (framed: boolean): OutputField[] => [
  { key: "n", label: "Nº de paneles", unit: "ud" },
  { key: "np", label: "Nº de postes", unit: "ud" },
  { key: "pitch", label: "Distancia entre ejes de postes", unit: "mm" },
  { key: "vano", label: "Vano libre entre postes", unit: "mm" },
  { key: "wp", label: "Ancho de panel", unit: "mm", main: true },
  { key: "hp", label: "Alto de panel", unit: "mm", main: true },
  { key: "hpo", label: "Largo total del poste", unit: "mm" },
  ...(framed
    ? ([
        { key: "wi", label: "Ancho interior de malla", unit: "mm" },
        { key: "hi", label: "Alto interior de malla", unit: "mm" },
      ] as OutputField[])
    : []),
];

const rigidClient: Field[] = [
  { key: "L", label: "Longitud total del tramo", hint: "exterior a exterior de postes" },
  { key: "H", label: "Altura total visible" },
  { key: "wmax", label: "Ancho máximo de panel" },
];

const rigidMargins = (framed: boolean): Field[] => [
  { key: "p", label: "Ancho del poste" },
  { key: "h", label: "Holgura panel–poste (por lado)" },
  { key: "s", label: "Separación al suelo" },
  { key: "e", label: "Anclaje del poste" },
  ...(framed
    ? [
        { key: "mh", label: "Perfil horizontal del marco" },
        { key: "mv", label: "Perfil vertical del marco" },
      ]
    : []),
];

/* ---------- Catalogue (Excel RECETAS) ---------- */

const POST_ROLES = ["POSTE 60X40", "POSTE 50", "POSTE 80"];
const PROFILE_ROLES = ["PERFIL 40X40", "PERFIL 30X30", "PERFIL 80X80"];

const postSlot = (recipeRole: string): CatalogSlot => ({
  id: "poste",
  label: "Poste",
  recipeRole,
  candidates: [recipeRole, ...POST_ROLES.filter((r) => r !== recipeRole)],
  drives: [{ key: "p", dim: "width" }],
  need: (v) => v.H + v.e,
  needLabel: "largo total del poste",
});

const rigidGeometry: CatalogLink["geometry"] = (v, o) => ({
  length: v.L / 1000,
  height: v.H / 1000,
  spans: o.n,
  posts: o.np,
  corners: 0,
});

const framedCatalog: CatalogLink = {
  product: "Verja metálica enmarcada",
  slots: [
    postSlot("POSTE 60X40"),
    {
      id: "marco-h",
      label: "Perfil horizontal del marco",
      recipeRole: "PERFIL 40X40",
      candidates: PROFILE_ROLES,
      drives: [{ key: "mh", dim: "width" }],
    },
    {
      id: "marco-v",
      label: "Perfil vertical del marco",
      recipeRole: "PERFIL 30X30",
      candidates: ["PERFIL 30X30", ...PROFILE_ROLES.filter((r) => r !== "PERFIL 30X30")],
      drives: [{ key: "mv", dim: "width" }],
    },
    {
      id: "mallazo",
      label: "Contenido",
      recipeRole: "MALLAZO",
      candidates: ["MALLAZO"],
      need: (_v, o) => o.hi,
      needLabel: "alto interior de malla",
    },
  ],
  geometry: rigidGeometry,
  exact: {
    // Horizontals run the full panel width; verticals fit between them.
    2: {
      quantity: (_v, o) => (o.n * 2 * o.wp) / 1000,
      note: "2 horizontales × ancho de panel, por panel.",
    },
    3: {
      quantity: (v, o) => (o.n * 2 * (o.hp - 2 * v.mh)) / 1000,
      note: "2 verticales × (alto de panel − 2 horizontales), por panel.",
    },
  },
  extras: [FENCE_EXTRAS.tela, FENCE_EXTRAS.desmontaje],
};

const meshCatalog: CatalogLink = {
  product: "Verja Metálica Electrosoldada",
  slots: [
    postSlot("POSTE 50"),
    {
      id: "panel",
      label: "Contenido",
      recipeRole: "PANEL",
      candidates: ["PANEL"],
      need: (_v, o) => o.hp,
      needLabel: "alto de panel",
    },
  ],
  geometry: rigidGeometry,
  extras: [FENCE_EXTRAS.tela, FENCE_EXTRAS.desmontaje],
};

export const rigidaEnmarcadaDefinition: ProductDefinition = {
  id: "rigida-enmarcada",
  family: "Vallas",
  label: "Rígida enmarcada",
  client: rigidClient,
  margins: rigidMargins(true),
  defaults: { L: 12000, H: 2000, wmax: 2500, p: 60, h: 10, s: 50, e: 300, mh: 40, mv: 30 },
  compute: rigidCompute(true),
  outputs: rigidOutputs(true),
  checks: ["wp", "hp", "wi", "hi"],
  strips: rigidStrips(true),
  catalog: framedCatalog,
};

export const rigidaSinMarcoDefinition: ProductDefinition = {
  id: "rigida-sin-marco",
  family: "Vallas",
  label: "Rígida no enmarcada",
  client: rigidClient,
  margins: rigidMargins(false),
  defaults: { L: 12000, H: 2000, wmax: 2500, p: 60, h: 20, s: 50, e: 300 },
  compute: rigidCompute(false),
  outputs: rigidOutputs(false),
  checks: ["wp", "hp"],
  strips: rigidStrips(false),
  catalog: meshCatalog,
};