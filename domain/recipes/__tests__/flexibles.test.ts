import { describe, it, expect } from "vitest";
import { vallasFlexiblesDefinitions } from "@/domain/catalog/vallas/flexibles";
import { rigidaSinMarcoDefinition } from "@/domain/catalog/vallas/rigidas";
import { defaultSelections, deriveRecipe, resolveCatalog } from "../engine";
import type { ProductDefinition, Selections } from "@/domain/models/product";

const st = vallasFlexiblesDefinitions.find((p) => p.id === "simple-torsion")!;

const run = (p: ProductDefinition, patch: Partial<Selections> = {}, values = p.defaults) => {
  const sel = { ...defaultSelections(p), ...patch };
  const res = resolveCatalog(p, values, sel);
  return { res, recipe: deriveRecipe(p, res, sel)! };
};
const line = (r: ReturnType<typeof run>["recipe"], role: string, group: string | null = null) =>
  r.lines.find((l) => l.role === role && l.group === group)!;

describe("simple torsión", () => {
  // Defaults: L 25000, H 1500, s 50, rem 300, dmax 3000, hil 3, e 600.
  const { res, recipe } = run(st);

  it("picks mesh by mesh height and post by total length", () => {
    const [malla, poste] = res.slots;
    expect(malla.need).toBe(1450);
    expect(malla.article?.key).toBe("MALLA ST|VERDE|150");
    expect(poste.need).toBe(2100);
    expect(poste.article?.key).toBe("POSTE 50|VERDE|235");
  });

  it("takes counts and lengths from the plano", () => {
    expect(line(recipe, "MALLA ST").quantity).toBeCloseTo(25.6); // 25 m + 2 × 0.3
    expect(line(recipe, "POSTE 50").quantity).toBe(10); // ⌈25/3⌉ + 1
    expect(line(recipe, "ALAMBRE TENSAR").quantity).toBeCloseTo(25 * 3 * 0.045);
    expect(line(recipe, "TENSOR").quantity).toBe(6); // 2 extremos × 3 hilos
    expect(line(recipe, "TORNAPUNTAS").article?.size).toBe(1.8); // ALTOS for 1.5 m
    expect(recipe.missing).toEqual([]);
  });

  it("offers 50/16 mesh only in galva", () => {
    const verde = res.slots[0].options.map((o) => o.article.role);
    expect(verde).not.toContain("MALLA ST 50/16");
    const galva = run(st, { color: "GALVA" }).res.slots[0].options.map((o) => o.article.role);
    expect(galva).toContain("MALLA ST 50/16");
  });

  it("adds extras as separate groups", () => {
    const r = run(st, { extras: ["antiescalada", "tela", "desmontaje"] }).recipe;
    expect(line(r, "BAYONETA LUX-50 0,30", "Suplemento antiescalada").quantity).toBe(10);
    expect(line(r, "TELA OCULTACION", "Tela de ocultación").article?.size).toBe(1.5);
    expect(line(r, "MANO DE OBRA", "Desmontaje y retirada de vallado").quantity).toBeCloseTo(2.5);
    // main recipe untouched
    expect(line(r, "TENSOR").quantity).toBe(6);
    expect(r.missing).toEqual([]);
  });

  it("antiescalada bayonets follow an ø80 post", () => {
    const r = run(st, {
      extras: ["antiescalada"],
      articles: { poste: "POSTE 80|VERDE|235" },
    }).recipe;
    expect(r.lines.some((l) => l.role === "BAYONETA LUX-80 0,30")).toBe(true);
    expect(r.lines.some((l) => l.role === "BAYONETA LUX-50 0,30")).toBe(false);
  });

  it("other flexible types price only the plano components", () => {
    for (const p of vallasFlexiblesDefinitions.filter((x) => x.id !== "simple-torsion")) {
      const { recipe } = run(p);
      expect(recipe.partial).toBe(true);
      const poste = recipe.lines.find((l) => l.role === "POSTE 50")!;
      expect(poste.quantity).toBe(10);
      expect(poste.article?.key).toBe("POSTE 50|VERDE|235");
      expect(recipe.lines.find((l) => l.role === "ALAMBRE TENSAR")!.quantity).toBeCloseTo(
        25 * 3 * 0.045
      );
      const malla = recipe.lines.find((l) => l.article == null)!;
      expect(malla.quantity).toBeCloseTo(25.6);
      expect(malla.status).toBe("No existe artículo");
      expect(recipe.cost).toBeCloseTo(poste.cost + recipe.lines[2].cost);
    }
  });
});

describe("rígida sin marco", () => {
  it("prices with panel picked by panel height", () => {
    const { res, recipe } = run(rigidaSinMarcoDefinition);
    expect(res.slots[1].article?.key).toBe("PANEL|VERDE|200");
    expect(line(recipe, "PIEZA FAX").quantity).toBe(24); // 6 postes × 4
    expect(recipe.missing).toEqual([]);
  });
});
