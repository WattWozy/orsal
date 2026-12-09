import { describe, it, expect } from "vitest";
import { rigidaEnmarcadaDefinition as framed } from "@/domain/catalog/vallas/rigidas";
import { defaultSelections, deriveRecipe, resolveCatalog } from "../engine";
import type { Selections } from "@/domain/models/product";

const sel = (patch: Partial<Selections> = {}): Selections => ({
  ...defaultSelections(framed),
  ...patch,
});

describe("resolveCatalog (rígida enmarcada)", () => {
  it("defaults to the recipe's own roles and fixes the section inputs", () => {
    const r = resolveCatalog(framed, framed.defaults, sel());
    const byId = Object.fromEntries(r.slots.map((s) => [s.slot.id, s]));

    expect(byId.poste.article?.role).toBe("POSTE 60X40");
    expect(byId["marco-h"].article?.role).toBe("PERFIL 40X40");
    expect(byId["marco-v"].article?.role).toBe("PERFIL 30X30");
    expect(r.values).toMatchObject({ p: 60, mh: 40, mv: 30 });
    expect(r.driven).toHaveProperty("p");
  });

  it("flags a post too short for H + anclaje", () => {
    // 2000 + 600 = 2600 mm; the longest 60x40 post is 2 m.
    const poste = resolveCatalog(framed, framed.defaults, sel()).slots[0];
    expect(poste.need).toBe(2600);
    expect(poste.fits).toBe(false);
    expect(poste.warning).toMatch(/2600 mm/);
  });

  it("picks the smallest post that fits when one does", () => {
    const poste = resolveCatalog(framed, { ...framed.defaults, H: 1400, e: 0 }, sel()).slots[0];
    expect(poste.article?.size).toBe(1.5);
    expect(poste.fits).toBe(true);
  });

  it("a manual article overrides the default and changes the post width", () => {
    const r = resolveCatalog(
      framed,
      framed.defaults,
      sel({ articles: { poste: "POSTE 50|VERDE|340" } })
    );
    expect(r.slots[0].auto).toBe(false);
    expect(r.slots[0].fits).toBe(true);
    expect(r.values.p).toBe(50);
  });

  it("picks mallazo by the interior height", () => {
    const mallazo = resolveCatalog(framed, framed.defaults, sel()).slots[3];
    expect(mallazo.need).toBe(1870);
    expect(mallazo.article?.key).toBe("MALLAZO|GALVA|200");
  });
});

describe("deriveRecipe (rígida enmarcada)", () => {
  const res = resolveCatalog(framed, framed.defaults, sel());
  const recipe = deriveRecipe(framed, res, sel())!;
  const line = (i: number) => recipe.lines.find((l) => l.index === i)!;

  it("counts posts and panels from the drawing", () => {
    expect(line(1).quantity).toBe(6); // postes = paneles + 1
    expect(line(4).quantity).toBe(5); // mallazos
  });

  it("measures frame profiles on the plano", () => {
    expect(line(2).source).toBe("plano");
    expect(line(2).quantity).toBeCloseTo((5 * 2 * 2308) / 1000);
    expect(line(3).quantity).toBeCloseTo((5 * 2 * (1950 - 80)) / 1000);
  });

  it("only includes lines for the chosen anclaje", () => {
    expect(recipe.lines.some((l) => l.role === "SIKA")).toBe(true);
    expect(recipe.lines.some((l) => l.role === "HORMIGON")).toBe(false);

    const hormigon = sel({ variant: "Hormigón" });
    const r2 = deriveRecipe(framed, resolveCatalog(framed, framed.defaults, hormigon), hormigon)!;
    expect(r2.lines.some((l) => l.role === "HORMIGON")).toBe(true);
  });

  it("adds up to a priced total with no missing articles", () => {
    expect(recipe.missing).toEqual([]);
    expect(recipe.cost).toBeCloseTo(recipe.materialCost + recipe.laborCost);
    expect(recipe.cost).toBeGreaterThan(0);
  });
});
