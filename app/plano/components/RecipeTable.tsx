"use client";

import { useEffect, useMemo, useState } from "react";
import type { CustomLine, LineOverride } from "@/domain/models/product";
import type { RecipeLine, RecipeResult } from "@/domain/recipes/engine";
import { ARTICLES, ROLES } from "@/domain/recipes/model";

const num2 = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 2 });
const eur = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface RecipeEdits {
  overrideLine: <K extends keyof LineOverride>(
    id: string,
    key: K,
    value: LineOverride[K] | undefined
  ) => void;
  restoreRemovedLines: () => void;
  addCustomLine: (line: Omit<CustomLine, "id">) => void;
  updateCustomLine: (id: string, patch: Partial<CustomLine>) => void;
  removeCustomLine: (id: string) => void;
}

/**
 * Number input that commits on blur / Enter. Committing an empty field
 * calls onCommit(undefined) (= back to the computed value); Escape cancels.
 */
function EditNum({
  value,
  onCommit,
  edited,
  title,
  label,
}: {
  value: number | null;
  onCommit: (n: number | undefined) => void;
  edited?: boolean;
  title?: string;
  label: string;
}) {
  const shown = value == null ? "" : String(round2(value));
  const [draft, setDraft] = useState(shown);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(shown);
  }, [shown, focused]);

  const commit = () => {
    setFocused(false);
    if (draft === shown) return;
    const n = Number(draft.replace(",", "."));
    if (draft.trim() === "") onCommit(undefined);
    else if (Number.isFinite(n) && n >= 0) onCommit(n);
    else setDraft(shown);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      className={"cell" + (edited ? " edited" : "")}
      title={title}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") {
          setDraft(shown);
          setFocused(false);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

const computedHint = (v: number | null) =>
  v == null ? "Sin valor calculado" : `Calculado: ${num2(v)} (vacía el campo para volver a él)`;

function LineRow({ l, edits }: { l: RecipeLine; edits: RecipeEdits }) {
  const custom = l.source === "manual";
  const customId = custom ? l.id.slice("custom#".length) : "";
  const anyEdit = l.edited.quantity || l.edited.unitCost;

  const setQty = (n: number | undefined) =>
    custom
      ? edits.updateCustomLine(customId, { quantity: n ?? 0 })
      : edits.overrideLine(l.id, "quantity", n);
  const setCost = (n: number | undefined) =>
    custom
      ? edits.updateCustomLine(customId, { unitCost: n ?? 0 })
      : edits.overrideLine(l.id, "unitCost", n);

  return (
    <tr className={l.status !== "OK" ? "bad" : undefined} title={l.note ?? undefined}>
      <td>
        {l.article?.name ?? l.role}
        <small>
          {l.group ? `${l.group} · ` : ""}
          {custom ? "añadida a mano" : l.article ? l.role : "sin artículo"}
          {l.source === "plano" ? " · medido en el plano" : ""}
          {l.status !== "OK" ? ` · ${l.status}` : ""}
        </small>
      </td>
      <td className="n">
        <EditNum
          label={`Cantidad de ${l.article?.name ?? l.role}`}
          value={l.quantity}
          edited={l.edited.quantity}
          title={custom ? undefined : computedHint(l.defaultQuantity)}
          onCommit={setQty}
        />{" "}
        <span className="u">{l.unit}</span>
      </td>
      <td className="n">
        <EditNum
          label={`Precio por unidad de ${l.article?.name ?? l.role}`}
          value={l.unitCost}
          edited={l.edited.unitCost}
          title={custom ? undefined : computedHint(l.defaultUnitCost)}
          onCommit={setCost}
        />
      </td>
      <td className="n">{eur(l.cost)}</td>
      <td className="act">
        {anyEdit && (
          <button
            type="button"
            title="Volver a los valores calculados"
            aria-label="Volver a los valores calculados"
            onClick={() => {
              edits.overrideLine(l.id, "quantity", undefined);
              edits.overrideLine(l.id, "unitCost", undefined);
            }}
          >
            ↺
          </button>
        )}
        <button
          type="button"
          title="Quitar línea"
          aria-label="Quitar línea"
          onClick={() =>
            custom ? edits.removeCustomLine(customId) : edits.overrideLine(l.id, "removed", true)
          }
        >
          ✕
        </button>
      </td>
    </tr>
  );
}

const FREE = "__free__";

function AddLineRow({ onAdd }: { onAdd: RecipeEdits["addCustomLine"] }) {
  const groups = useMemo(() => {
    const byRole = new Map<string, typeof ARTICLES>();
    for (const a of ARTICLES) byRole.set(a.role, [...(byRole.get(a.role) ?? []), a]);
    return [...byRole.entries()].sort(([a], [b]) => a.localeCompare(b, "es"));
  }, []);

  const [key, setKey] = useState(FREE);
  const [label, setLabel] = useState("");
  const [unit, setUnit] = useState("ud");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");

  const article = key === FREE ? null : ARTICLES.find((a) => a.key === key) ?? null;

  const pick = (k: string) => {
    setKey(k);
    const a = ARTICLES.find((x) => x.key === k);
    if (a) {
      setUnit(a.useUnit ?? ROLES.get(a.role)?.unit ?? "ud");
      setPrice(a.unitCost == null ? "" : String(round2(a.unitCost)));
    }
  };

  const q = Number(qty.replace(",", "."));
  const p = Number(price.replace(",", "."));
  const valid =
    (article || label.trim()) && Number.isFinite(q) && q > 0 && price.trim() !== "" && Number.isFinite(p) && p >= 0;

  const add = () => {
    if (!valid) return;
    onAdd({
      label: article?.name ?? label.trim(),
      articleKey: article?.key,
      unit,
      quantity: q,
      unitCost: p,
    });
    setKey(FREE);
    setLabel("");
    setUnit("ud");
    setQty("1");
    setPrice("");
  };

  return (
    <tr className="add">
      <td>
        <select aria-label="Artículo a añadir" value={key} onChange={(e) => pick(e.target.value)}>
          <option value={FREE}>Línea libre…</option>
          {groups.map(([role, list]) => (
            <optgroup key={role} label={role}>
              {list.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {!article && (
          <div className="free">
            <input
              aria-label="Descripción"
              placeholder="Descripción"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <input
              aria-label="Unidad"
              placeholder="ud"
              className="unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
          </div>
        )}
      </td>
      <td className="n">
        <input
          aria-label="Cantidad"
          inputMode="decimal"
          className="cell"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
        />{" "}
        <span className="u">{unit}</span>
      </td>
      <td className="n">
        <input
          aria-label="Precio por unidad"
          inputMode="decimal"
          className="cell"
          placeholder="€"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </td>
      <td className="n">{valid ? eur(q * p) : ""}</td>
      <td className="act">
        <button type="button" className="primary" disabled={!valid} onClick={add}>
          Añadir
        </button>
      </td>
    </tr>
  );
}

export function RecipeTable({ recipe, edits }: { recipe: RecipeResult; edits: RecipeEdits }) {
  return (
    <table className="recipe">
      <caption>
        {recipe.partial
          ? "Componentes del plano (precios de catálogo)"
          : "Receta de materiales (catálogo Excel)"}
        {recipe.partial && (
          <small>
            Sin receta en el Excel: solo se valoran las piezas del plano. Faltan tornapuntas,
            tensores, anclaje y mano de obra.
          </small>
        )}
        <small>
          Cantidad y €/ud son editables: vacía un campo o pulsa ↺ para volver al valor calculado.
        </small>
      </caption>
      <thead>
        <tr>
          <th>Pieza</th>
          <th className="n">Cantidad</th>
          <th className="n">€/ud</th>
          <th className="n">Coste</th>
          <th aria-label="Acciones" />
        </tr>
      </thead>
      <tbody>
        {recipe.lines.map((l) => (
          <LineRow key={l.id} l={l} edits={edits} />
        ))}
        <AddLineRow onAdd={edits.addCustomLine} />
      </tbody>
      <tfoot>
        {recipe.removed.length > 0 && (
          <tr>
            <td colSpan={5}>
              {recipe.removed.length === 1
                ? "1 línea quitada"
                : `${recipe.removed.length} líneas quitadas`}{" "}
              ({recipe.removed.map((l) => l.article?.name ?? l.role).join(", ")}) ·{" "}
              <button type="button" className="link" onClick={edits.restoreRemovedLines}>
                Restaurar
              </button>
            </td>
          </tr>
        )}
        {recipe.missing.length > 0 && (
          <tr className="bad">
            <td colSpan={5}>Sin precio: {recipe.missing.join(", ")}</td>
          </tr>
        )}
        <tr>
          <td colSpan={3}>Material</td>
          <td className="n">{eur(recipe.materialCost)}</td>
          <td />
        </tr>
        <tr>
          <td colSpan={3}>Mano de obra ({num2(recipe.laborHours)} h)</td>
          <td className="n">{eur(recipe.laborCost)}</td>
          <td />
        </tr>
        <tr className="main">
          <td colSpan={3}>Coste</td>
          <td className="n">{eur(recipe.cost)}</td>
          <td />
        </tr>
        <tr className="main">
          <td colSpan={3}>PVP orientativo (coste + margen)</td>
          <td className="n">{eur(recipe.salePrice)}</td>
          <td />
        </tr>
      </tfoot>
    </table>
  );
}
