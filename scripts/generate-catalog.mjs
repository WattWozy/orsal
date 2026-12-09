// Genera data/generated.json a partir de «Cercados_Orsal_presupuestos_v6.1.xlsx».
//
// El modelo v6.1 es paramétrico: una línea de presupuesto es
//   (producto, largo/ancho, alto, color, variante, esquinas)
// y su coste sale de:
//   RECETAS     → cuántas piezas de cada rol según la geometría
//   INVARIANTES → parámetros, tabla ALTOS, roles, reglas, formatos de compra
//   CATALOGO    → qué artículo (y precio) corresponde a cada Rol|Color|Medida
//
// Este script replica las fórmulas de la hoja PRUEBAS, las valida contra los
// casos reales que trae el libro y exporta:
//   - model:      el modelo completo, para poder calcular cualquier línea en la app
//   - families:   el formato anterior (precio de referencia por producto), para
//                 que data/catalog.ts y PriceCalculator sigan funcionando
//   - validation: el resultado de recalcular los casos de PRUEBAS
//
// Uso: node scripts/generate-catalog.mjs [ruta.xlsx] [--margin=0.3]

import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const XLSX = require("xlsx");

const args = process.argv.slice(2);
const input =
  args.find((a) => !a.startsWith("--")) ?? "./Cercados_Orsal_presupuestos_v6.1.xlsx";

// v6.1 solo calcula COSTE (sin margen). El margen comercial venía de la
// calculadora anterior (PARAMETROS «Margen comercial (%)» = 0,30); se mantiene
// para el precio de venta de referencia del formato `families`.
const marginArg = args.find((a) => a.startsWith("--margin="));
const MARGIN = marginArg ? Number(marginArg.split("=")[1]) : 0.3;

// Configuración de referencia con la que se calcula el precio por unidad del
// formato `families` (el coste por metro depende del largo: postes redondeados).
const REFERENCE = {
  length: 100, // m de valla
  doorWidth: 4, // m de hueco de puerta (y de cremallera del motor)
  height: 2,
  color: "VERDE",
  corners: 0
};

// Tolerancia al comparar con los costes que Excel dejó calculados en PRUEBAS.
const TOLERANCE = 0.01;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const output = path.resolve(__dirname, "../data/generated.json");

/* ------------------------------------------------------------------ utils */

const slugify = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const round2 = (n) => Math.round(n * 100) / 100;
const isBlank = (v) => v === null || v === undefined || v === "";
const str = (v) => (isBlank(v) ? null : String(v).trim());
const num = (v) => (typeof v === "number" ? v : isBlank(v) ? null : Number(v));
// ROUNDUP(x; 0) de Excel, sin que 7,5/2,5 = 3,0000000004 suba a 4.
const roundUp = (x) => Math.ceil(x - 1e-9);
// Parte «Medida» de la clave: ROUND(medida*100; 0) o «Todos».
const measureKey = (m) => (typeof m === "number" ? String(Math.round(m * 100)) : m);

const warnings = [];
const warn = (msg) => warnings.push(msg);

/* --------------------------------------------------------------- workbook */

const wb = XLSX.readFile(input, { cellFormula: false, cellHTML: false, cellStyles: false });

const cellValue = (sheet, r, c) => {
  const cell = wb.Sheets[sheet][XLSX.utils.encode_cell({ r, c })];
  return cell ? cell.v : null;
};

const definedNames = new Map((wb.Workbook?.Names ?? []).map((n) => [n.Name, n.Ref]));

// Devuelve { sheet, s, e } de un nombre definido del libro (p. ej. «L_ROLES»).
function namedRange(name) {
  const ref = definedNames.get(name);
  if (!ref) throw new Error(`El libro no define el nombre «${name}»`);
  const [sheetPart, area] = ref.split("!");
  const sheet = sheetPart.replace(/^'|'$/g, "");
  return { sheet, ...XLSX.utils.decode_range(area.replace(/\$/g, "")) };
}

const namedValue = (name) => {
  const { sheet, s } = namedRange(name);
  return cellValue(sheet, s.r, s.c);
};

// Filas de una tabla de INVARIANTES: se ancla en un rango con nombre (una
// columna) y se leen las columnas pedidas en esas mismas filas.
function namedTable(anchor, columns) {
  const { sheet, s, e } = namedRange(anchor);
  const rows = [];
  for (let r = s.r; r <= e.r; r++) {
    const key = str(cellValue(sheet, r, s.c));
    if (!key) continue;
    const row = {};
    for (const [field, col] of Object.entries(columns)) {
      row[field] = cellValue(sheet, r, XLSX.utils.decode_col(col));
    }
    rows.push(row);
  }
  return rows;
}

const sheetRows = (name) => {
  if (!wb.Sheets[name]) throw new Error(`No se encontró la hoja: ${name}`);
  return XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: null });
};

/* ------------------------------------------------------------ INVARIANTES */

const parameters = namedTable("PARAM_NOMBRE", { label: "A", value: "B", unit: "C", status: "D", name: "E", notes: "F" })
  .map((p) => ({
    name: str(p.name),
    label: str(p.label),
    value: num(p.value),
    unit: str(p.unit),
    status: str(p.status),
    notes: str(p.notes)
  }));
const param = Object.fromEntries(parameters.map((p) => [p.name, p.value]));

for (const required of ["PRECIO_HORA", "EXTREMOS", "SEP_BARROTES"]) {
  if (typeof param[required] !== "number") throw new Error(`Parámetro sin valor: ${required}`);
}

const heights = namedTable("ALTO_VALLA", { height: "A", postLength: "B", strutLength: "C", wires: "D", status: "E", notes: "F" })
  .map((h) => ({
    height: num(h.height),
    postLength: num(h.postLength),
    strutLength: num(h.strutLength),
    wires: num(h.wires),
    status: str(h.status),
    notes: str(h.notes)
  }));
const heightRow = (h) => heights.find((row) => Math.abs(row.height - h) < 1e-9);

const products = namedTable("L_PRODUCTOS", {
  name: "A", odooLine: "B", separationParam: "C", separation: "D",
  attributes: "E", derivedFrom: "F", status: "J", description: "L"
}).map((p) => {
  const separationParam = str(p.separationParam);
  return {
    name: str(p.name),
    odooLine: str(p.odooLine),
    separationParam,
    separation: param[separationParam] ?? num(p.separation),
    attributes: str(p.attributes),
    derivedFrom: str(p.derivedFrom),
    status: str(p.status),
    description: str(p.description)
  };
});
const productByName = new Map(products.map((p) => [p.name, p]));

const roles = namedTable("L_ROLES", { name: "A", unit: "B", pickBy: "C", color: "D", description: "E" })
  .map((r) => ({
    name: str(r.name),
    unit: str(r.unit),
    pickBy: str(r.pickBy),
    color: str(r.color),
    description: str(r.description)
  }));
const roleByName = new Map(roles.map((r) => [r.name, r]));

const rules = namedTable("L_REGLAS", { name: "A", value: "B", notes: "C" })
  .map((r) => ({ name: str(r.name), value: num(r.value), notes: str(r.notes) }));
const ruleValue = new Map(rules.map((r) => [r.name, r.value]));
for (const r of rules) {
  if (typeof r.value !== "number" || Number.isNaN(r.value)) {
    throw new Error(`La regla «${r.name}» no tiene valor calculado. Abre y guarda el libro en Excel para recalcular.`);
  }
}

const formats = namedTable("L_FORMATOS", { name: "A", yield: "B", unit: "C", notes: "D" })
  .map((f) => ({ name: str(f.name), yield: num(f.yield), unit: str(f.unit), notes: str(f.notes) }));
const formatByName = new Map(formats.map((f) => [f.name, f]));

const listOf = (name) => namedTable(name, { v: "A", d: "B" }).map((r) => ({ name: str(r.v), description: str(r.d) }));
const measures = listOf("L_MEDIDAS");
const pickByOptions = listOf("L_ELIGE");
const colors = listOf("L_COLORES");
const variants = listOf("L_ANCLAJES");

// Las fórmulas de PRUEBAS dependen de estas listas fijas: si el libro añade
// una medida nueva, este script tiene que aprender a calcularla.
const MEASURES = {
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
  "m de barrote": (g) => g.bars * g.height
};
const PICK_BY = {
  "Alto de valla": (g) => g.height,
  "Largo de poste": (g) => g.postLength,
  "Largo de tornapuntas": (g) => g.strutLength,
  "Sin medida": () => "Todos"
};
for (const m of measures) if (!MEASURES[m.name]) throw new Error(`Medida desconocida en INVARIANTES: «${m.name}»`);
for (const p of pickByOptions) if (!PICK_BY[p.name]) throw new Error(`«Elige artículo por» desconocido: «${p.name}»`);

/* --------------------------------------------------------------- CATALOGO */

const articles = [];
const articleByKey = new Map();

for (const row of sheetRows("CATALOGO")) {
  const role = str(row["Rol"]);
  if (!role) continue;

  const color = str(row["Color"]);
  const size = num(row["Medida (m)"]);
  const purchaseFormat = str(row["Se compra en"]);
  const netPrice = num(row["Precio neto (€)"]);
  const format = formatByName.get(purchaseFormat);
  const key = `${role}|${color}|${size == null ? "Todos" : measureKey(size)}`;
  const unitCost = netPrice != null && format?.yield ? netPrice / format.yield : null;

  if (!roleByName.has(role)) warn(`CATALOGO: rol inexistente «${role}» (${key})`);
  if (!format) warn(`CATALOGO: formato de compra inexistente «${purchaseFormat}» (${key})`);
  else if (roleByName.has(role) && format.unit !== roleByName.get(role).unit) {
    warn(`CATALOGO: «${purchaseFormat}» no rinde en ${roleByName.get(role).unit} (${key})`);
  }

  const cachedCost = num(row["Coste por unidad de uso (€, auto)"]);
  if (unitCost != null && cachedCost != null && Math.abs(unitCost - cachedCost) > 1e-6) {
    warn(`CATALOGO: coste calculado ${unitCost} ≠ Excel ${cachedCost} (${key})`);
  }

  const article = {
    key,
    supplierCode: str(row["Código proveedor"]),
    supplier: str(row["Proveedor"]),
    name: str(row["Artículo (texto de la tarifa)"]),
    role,
    color,
    size,
    purchaseFormat,
    listPrice: num(row["PVP tarifa (€)"]),
    netPrice,
    yield: format?.yield ?? null,
    useUnit: roleByName.get(role)?.unit ?? null,
    unitCost,
    priceSource: str(row["Fuente del precio"]),
    notes: str(row["Notas de la tarifa"]),
    previousPrice: num(row["Precio en v5.1 (€, misma unidad de compra)"]),
    previousArticle: str(row["Artículo de v5.1 comparado"])
  };
  articles.push(article);

  // Como MATCH de Excel: si hay duplicados manda el primero.
  if (articleByKey.has(key)) warn(`CATALOGO: artículo duplicado ${key}`);
  else articleByKey.set(key, article);
}

/* ---------------------------------------------------------------- RECETAS */

const recipes = [];
for (const row of sheetRows("RECETAS")) {
  const product = str(row["Producto"]);
  const role = str(row["Rol (pieza)"]);
  if (!product || !role) continue;

  const recipe = {
    product,
    index: num(row["Nº (auto)"]),
    role,
    per: str(row["Por (medida)"]),
    quantity: num(row["Cantidad"]) ?? 0,
    rule: str(row["Regla (multiplica)"]) ?? "—",
    onlyWithVariant: str(row["Solo con variante"]),
    notes: str(row["Notas"])
  };

  if (!productByName.has(product)) warn(`RECETAS: producto no listado en INVARIANTES «${product}»`);
  if (!roleByName.has(role)) throw new Error(`RECETAS: rol desconocido «${role}» (${product} #${recipe.index})`);
  if (!MEASURES[recipe.per]) throw new Error(`RECETAS: medida desconocida «${recipe.per}» (${product} #${recipe.index})`);
  if (!ruleValue.has(recipe.rule)) throw new Error(`RECETAS: regla desconocida «${recipe.rule}» (${product} #${recipe.index})`);

  recipes.push(recipe);
}
const recipesByProduct = Map.groupBy
  ? Map.groupBy(recipes, (r) => r.product)
  : recipes.reduce((m, r) => m.set(r.product, [...(m.get(r.product) ?? []), r]), new Map());

/* ------------------------------------------------------------- evaluación */

// Réplica de un bloque de PRUEBAS: calcula el coste de una línea.
function evaluateLine({ product: productName, length, height, color, variant = null, corners = 0 }) {
  const product = productByName.get(productName);
  if (!product) throw new Error(`Producto desconocido: ${productName}`);

  const sep = product.separation;
  const alto = height == null ? null : heightRow(height);
  const spans = roundUp(length / sep);
  const g = {
    length,
    height,
    corners,
    spans,
    posts: spans + 1,
    tensionPoints: param.EXTREMOS + corners,
    bars: roundUp(length / param.SEP_BARROTES),
    wires: alto?.wires ?? null,
    postLength: alto?.postLength ?? null,
    strutLength: alto?.strutLength ?? null
  };

  const lines = [];
  for (const recipe of recipesByProduct.get(productName) ?? []) {
    const role = roleByName.get(recipe.role);
    const applies = !recipe.onlyWithVariant || recipe.onlyWithVariant === variant;

    const measure = MEASURES[recipe.per](g);
    const quantity =
      applies && typeof measure === "number" ? measure * recipe.quantity * ruleValue.get(recipe.rule) : null;

    const articleColor = role.color === "Según la línea" ? color : role.color;
    const articleSize = PICK_BY[role.pickBy](g);
    const key = `${recipe.role}|${articleColor}|${measureKey(articleSize)}`;
    const article = articleByKey.get(key);

    let status = "OK";
    if (applies && measure == null) status = "Alto no está en ALTOS";
    else if (!article) status = "No existe artículo";
    else if (article.unitCost == null) status = "Sin precio";

    const cost = quantity != null && article?.unitCost != null ? quantity * article.unitCost : 0;

    lines.push({
      index: recipe.index,
      role: recipe.role,
      per: recipe.per,
      applies,
      measure,
      quantity,
      unit: role.unit,
      key,
      article: article?.name ?? null,
      unitCost: article?.unitCost ?? null,
      cost,
      status
    });
  }

  const applied = lines.filter((l) => l.applies);
  const isLabor = (l) => l.role === "MANO DE OBRA";
  const missing = applied.filter((l) => l.status === "No existe artículo" || l.status === "Sin precio");

  return {
    lines,
    cost: applied.reduce((s, l) => s + l.cost, 0),
    materialCost: applied.filter((l) => !isLabor(l)).reduce((s, l) => s + l.cost, 0),
    laborCost: applied.filter(isLabor).reduce((s, l) => s + l.cost, 0),
    laborHours: applied.filter(isLabor).reduce((s, l) => s + (l.quantity ?? 0), 0),
    missing: missing.map((l) => `${l.role} (${l.status})`),
    invalid: applied.some((l) => l.status === "Alto no está en ALTOS")
  };
}

/* ------------------------------------------- validación contra PRUEBAS */

const testCases = [];
{
  const sheet = "PRUEBAS";
  const range = XLSX.utils.decode_range(wb.Sheets[sheet]["!ref"]);
  for (let r = range.s.r; r < range.e.r; r++) {
    if (cellValue(sheet, r, 1) !== "Presupuesto" || cellValue(sheet, r, 2) !== "Producto") continue;
    const at = (c) => cellValue(sheet, r + 1, c);
    const product = str(at(2));
    if (!product) continue;
    testCases.push({
      quote: str(at(1)),
      product,
      length: num(at(3)),
      height: num(at(4)),
      color: str(at(5)),
      variant: str(at(6)),
      corners: num(at(7)) ?? 0,
      saleLine: num(at(9)),
      expectedCost: num(at(10)),
      expectedMissing: num(at(14)) ?? 0
    });
  }
}

const validation = testCases.map((tc) => {
  const result = evaluateLine(tc);
  const diff = tc.expectedCost == null ? null : result.cost - tc.expectedCost;
  return {
    quote: tc.quote,
    product: tc.product,
    input: { length: tc.length, height: tc.height, color: tc.color, variant: tc.variant, corners: tc.corners },
    saleLine: tc.saleLine,
    cost: round2(result.cost),
    expectedCost: tc.expectedCost == null ? null : round2(tc.expectedCost),
    missing: result.missing,
    ok: diff != null && Math.abs(diff) <= TOLERANCE && result.missing.length === tc.expectedMissing
  };
});
const failed = validation.filter((v) => !v.ok);

/* ------------------------------------------------- formato `families` */

// v6.1 no trae familia ni unidad de venta: se deducen del nombre del producto.
function classify(name) {
  if (/^puerta/i.test(name)) return { family: "Puertas", unit: "ud" };
  if (/motor|fotoc/i.test(name)) return { family: "Automatismos", unit: "ud" };
  if (/desmontaje/i.test(name)) return { family: "Servicios", unit: "m" };
  return { family: "Vallas", unit: "m" };
}

const heightDependentMeasures = new Set([
  "m de hilo", "hilo en punto de tensión", "m²", "m alto por vano", "m alto", "perímetro", "m de barrote"
]);

function productOptions(productName) {
  const rows = recipesByProduct.get(productName) ?? [];
  const usesHeight = rows.some(
    (r) => heightDependentMeasures.has(r.per) || roleByName.get(r.role).pickBy !== "Sin medida"
  );
  const usesColor = rows.some((r) => roleByName.get(r.role).color === "Según la línea");
  const recipeVariants = [...new Set(rows.map((r) => r.onlyWithVariant).filter(Boolean))];
  return {
    heights: usesHeight ? heights.map((h) => h.height) : [null],
    colors: usesColor ? colors.map((c) => c.name).filter((c) => c !== "Todos") : [null],
    // Una sola variante (p. ej. «Zócalo chapa») es opcional; si hay varias
    // (Sika / Hormigón, Apertura manual / automática) hay que elegir una.
    variants: recipeVariants.length === 1 ? [null, ...recipeVariants] : recipeVariants.length ? recipeVariants : [null]
  };
}

const calculatedProducts = products.map((product) => {
  const { family, unit } = classify(product.name);
  const refLength = unit === "ud" ? REFERENCE.doorWidth : REFERENCE.length;
  const options = productOptions(product.name);

  // Precio de cada combinación alto × color × variante a la medida de referencia.
  const priceTable = [];
  for (const height of options.heights) {
    for (const color of options.colors) {
      for (const variant of options.variants) {
        const r = evaluateLine({ product: product.name, length: refLength, height, color, variant, corners: REFERENCE.corners });
        if (r.invalid || r.missing.length > 0) continue;
        const perUnit = unit === "m" ? r.cost / refLength : r.cost;
        priceTable.push({
          height,
          color,
          variant,
          cost: round2(r.cost),
          costPerUnit: round2(perUnit),
          salePricePerUnit: round2(perUnit * (1 + MARGIN))
        });
      }
    }
  }

  // Configuración de referencia para los campos del formato anterior: la más
  // parecida a REFERENCE que tenga precio completo (p. ej. 50/16 solo en galva).
  const score = (e) =>
    (e.height === REFERENCE.height ? 0 : 4) + (e.color === REFERENCE.color ? 0 : 2) + (e.variant === options.variants[0] ? 0 : 1);
  const best = [...priceTable].sort((a, b) => score(a) - score(b))[0];
  const pick = (list, preferred) => (list.includes(preferred) ? preferred : list[0]);
  const reference = {
    length: refLength,
    height: best ? best.height : pick(options.heights, REFERENCE.height),
    color: best ? best.color : pick(options.colors, REFERENCE.color),
    variant: best ? best.variant : options.variants[0],
    corners: REFERENCE.corners
  };
  const ref = evaluateLine({ product: product.name, ...reference });
  const perUnit = unit === "m" ? 1 / refLength : 1;
  const priced = !ref.invalid && ref.missing.length === 0 && ref.lines.length > 0;

  return {
    id: slugify(product.name),
    name: product.name,
    description: product.description ?? "",
    family,
    subfamily: null,
    unit,
    odooLine: product.odooLine,
    attributes: product.attributes,
    status: product.status,
    options,
    reference,
    pricingConfigured: priced,
    missing: ref.missing,
    components: ref.lines
      .filter((l) => l.applies && l.quantity)
      .map((l) => ({
        materialId: l.key,
        name: l.article ?? l.role,
        quantity: l.quantity * perUnit,
        waste: 0,
        unit: l.unit,
        unitPrice: l.unitCost ?? 0,
        totalCost: l.cost * perUnit
      })),
    materialCost: round2(ref.materialCost * perUnit),
    laborCost: round2(ref.laborCost * perUnit),
    costPrice: round2(ref.cost * perUnit),
    salePrice: priced ? round2(ref.cost * perUnit * (1 + MARGIN)) : null,
    laborHours: ref.laborHours * perUnit,
    priceTable
  };
});

const families = Object.values(
  calculatedProducts.reduce((groups, product) => {
    groups[product.family] ??= { id: slugify(product.family), title: product.family, products: [] };
    groups[product.family].products.push(product);
    return groups;
  }, {})
);

/* ----------------------------------------------------------------- salida */

const result = {
  generatedAt: new Date().toISOString(),
  source: { file: path.basename(input), version: "v6.1" },
  currency: "EUR",
  pricing: {
    laborRate: param.PRECIO_HORA,
    margin: MARGIN,
    reference: REFERENCE
  },
  families,
  model: {
    parameters,
    heights,
    products,
    roles,
    rules,
    measures,
    pickBy: pickByOptions,
    formats,
    colors,
    variants,
    articles,
    recipes
  },
  validation,
  warnings
};

fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(result, null, 2), "utf8");

console.log(`Catálogo generado: ${output}`);
console.log(`Productos: ${calculatedProducts.length} · Artículos: ${articles.length} · Filas de receta: ${recipes.length}`);
console.log(`Sin precio completo: ${calculatedProducts.filter((p) => !p.pricingConfigured).map((p) => p.name).join(", ") || "ninguno"}`);
console.log(`PRUEBAS: ${validation.length - failed.length}/${validation.length} casos coinciden con Excel`);
for (const w of warnings) console.warn(`Aviso: ${w}`);

if (failed.length > 0) {
  for (const f of failed) {
    console.error(`✗ ${f.quote} · ${f.product}: ${f.cost} € (Excel ${f.expectedCost} €) ${f.missing.join(", ")}`);
  }
  process.exitCode = 1;
}
