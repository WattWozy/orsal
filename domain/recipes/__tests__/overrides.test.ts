import { describe, it, expect } from "vitest";
import { rigidaEnmarcadaDefinition as framed } from "@/domain/catalog/vallas/rigidas";
import { defaultSelections, deriveRecipe, resolveCatalog } from "../engine";
import type { Selections } from "@/domain/models/product";

const run = (patch: Partial<Selections>) => {
  const sel = { ...defaultSelections(framed), ...patch };
  return deriveRecipe(framed, resolveCatalog(framed, framed.defaults, sel), sel)!;
};
const base = run({});
const poste = (r: typeof base) => r.lines.find((l) => l.id === "#1")!;

describe("manual recipe edits", () => {
  it("overrides quantity and unit cost, keeping the computed defaults", () => {
    const r = run({ overrides: { "#1": { quantity: 8, unitCost: 10 } } });
    const l = poste(r);
    expect(l.quantity).toBe(8);
    expect(l.unitCost).toBe(10);
    expect(l.cost).toBe(80);
    expect(l.defaultQuantity).toBe(6);
    expect(l.defaultUnitCost).toBeCloseTo(poste(base).unitCost!);
    expect(l.edited).toEqual({ quantity: true, unitCost: true });
    expect(r.cost).toBeCloseTo(base.cost - poste(base).cost + 80);
  });

  it("removes a line from the totals but keeps it restorable", () => {
    const r = run({ overrides: { "#1": { removed: true } } });
    expect(r.lines.some((l) => l.id === "#1")).toBe(false);
    expect(r.removed.map((l) => l.id)).toEqual(["#1"]);
    expect(r.cost).toBeCloseTo(base.cost - poste(base).cost);
  });

  it("adds manual lines; labour articles count as mano de obra", () => {
    const r = run({
      custom: [
        { id: "a", label: "Transporte", unit: "ud", quantity: 1, unitCost: 50 },
        {
          id: "b",
          label: "Hora de montaje / taller",
          articleKey: "MANO DE OBRA|Todos|Todos",
          unit: "h",
          quantity: 2,
          unitCost: 22,
        },
      ],
    });
    expect(r.lines.filter((l) => l.source === "manual")).toHaveLength(2);
    expect(r.materialCost).toBeCloseTo(base.materialCost + 50);
    expect(r.laborCost).toBeCloseTo(base.laborCost + 44);
    expect(r.laborHours).toBeCloseTo(base.laborHours + 2);
  });

  it("a price typed on an unpriced line clears the warning", () => {
    const sel = { ...defaultSelections(framed), color: "GALVA" }; // no 60x40 post in galva
    const unpriced = deriveRecipe(framed, resolveCatalog(framed, framed.defaults, sel), sel)!;
    expect(unpriced.missing.length).toBeGreaterThan(0);
    const id = unpriced.lines.find((l) => l.status !== "OK")!.id;
    const fixed = run({ color: "GALVA", overrides: { [id]: { unitCost: 12 } } });
    expect(fixed.missing).toEqual([]);
  });
});
