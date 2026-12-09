"use client";

import type { Field } from "@/domain/models/product";
import {ProjectItems} from "@/components/ProjectItems";
import { PRODUCTS } from "@/domain/catalog";
import { getProductDrawing } from "./renderers";
import { useVisualizerState } from "./hooks/useVisualizerState";
import { VISUALIZER_CSS } from "@/util/visualizerStyles";
import { StripSvg, fmt } from "@/lib/scene";
import { catalogOptions, type ResolvedSlot, type RecipeResult } from "@/domain/recipes/engine";

const num2 = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 2 });
const eur = (n: number) =>
  n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });

function SlotSelect({
  r,
  onChange,
}: {
  r: ResolvedSlot;
  onChange: (key: string) => void;
}) {
  const id = `slot-${r.slot.id}`;
  const optLabel = (name: string, fits: boolean | null) =>
    fits === false ? `${name} · no alcanza` : name;
  return (
    <label className="sel" htmlFor={id}>
      {r.slot.label}
      <select
        id={id}
        className={r.warning ? "bad" : undefined}
        value={r.auto ? "" : (r.article?.key ?? "")}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">
          Automático{r.auto && r.article ? ` · ${r.article.name}` : ""}
        </option>
        {r.options.map(({ article, fits }) => (
          <option key={article.key} value={article.key}>
            {optLabel(article.name, fits)}
          </option>
        ))}
      </select>
      {r.need != null && (
        <small className="slot-need">
          {r.slot.needLabel}: {Math.round(r.need)} mm
        </small>
      )}
      {r.warning && <small className="slot-warn">{r.warning}</small>}
    </label>
  );
}

function RecipeTable({ recipe }: { recipe: RecipeResult }) {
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
      </caption>
      <thead>
        <tr>
          <th>Pieza</th>
          <th className="n">Cantidad</th>
          <th className="n">€/ud</th>
          <th className="n">Coste</th>
        </tr>
      </thead>
      <tbody>
        {recipe.lines.map((l) => (
          <tr key={l.id} className={l.status !== "OK" ? "bad" : undefined} title={l.note ?? undefined}>
            <td>
              {l.article?.name ?? l.role}
              <small>
                {l.group ? `${l.group} · ` : ""}
                {l.article ? l.role : "sin artículo"}
                {l.source === "plano" ? " · medido en el plano" : ""}
                {l.status !== "OK" ? ` · ${l.status}` : ""}
              </small>
            </td>
            <td className="n">
              {l.quantity == null ? "—" : num2(l.quantity)} <span className="u">{l.unit}</span>
            </td>
            <td className="n">{l.unitCost == null ? "—" : num2(l.unitCost)}</td>
            <td className="n">{eur(l.cost)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={3}>Material</td>
          <td className="n">{eur(recipe.materialCost)}</td>
        </tr>
        <tr>
          <td colSpan={3}>Mano de obra ({num2(recipe.laborHours)} h)</td>
          <td className="n">{eur(recipe.laborCost)}</td>
        </tr>
        {recipe.missing.length > 0 && (
          <tr className="bad">
            <td colSpan={4}>Sin precio: {recipe.missing.join(", ")}</td>
          </tr>
        )}
        <tr className="main">
          <td colSpan={3}>Coste</td>
          <td className="n">{eur(recipe.cost)}</td>
        </tr>
        <tr className="main">
          <td colSpan={3}>PVP orientativo (coste + margen)</td>
          <td className="n">{eur(recipe.salePrice)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

function NumInput({
  value,
  onChange,
  client,
  bad,
  id,
  locked,
}: {
  value: number;
  onChange: (n: number) => void;
  client?: boolean;
  bad?: boolean;
  id: string;
  locked?: boolean;
}) {
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      step="any"
      className={(client ? "client " : "") + (bad ? "bad" : "")}
      disabled={locked}
      value={Number.isFinite(value) ? value : ""}
      onChange={(e) =>
        onChange(e.target.value === "" ? NaN : Number(e.target.value))
      }
    />
  );
}

export default function ProductVisualizerPage() {
  const {
    order,
    updateOrder,
    product,
    productId,
    setProductId,
    v,
    evaluation,
    catalog,
    selections,
    updateSelections,
    setArticle,
    toggleExtra,
    recipe,
    wrapRef,
    isExporting,
    setField,
    resetValues,
    handleShare,
    isExportingProject,
    hasClient,
    handleShareProject,
    project, 
    editingId, 
    handleAdd, 
    handleEdit, 
    cancelEdit,
  } = useVisualizerState();

  const { inputsOk, outputs: o, checksOk, tooMany, canDraw } = evaluation;
  const Drawing = getProductDrawing(product.id);
  const families: Array<"Vallas" | "Puertas"> = ["Vallas", "Puertas"];

  const options = product.catalog ? catalogOptions(product.catalog) : null;

  const renderFields = (fields: Field[], client: boolean) =>
    fields.map((f) => {
      const drivenBy = catalog.driven[f.key];
      return (
        <div className="row" key={f.key}>
          <label htmlFor={`f-${f.key}`}>
            <span className="l">
              {f.label}
              {drivenBy ? <small>según «{drivenBy}»</small> : f.hint && <small>{f.hint}</small>}
            </span>
          </label>

          <NumInput
            id={`f-${f.key}`}
            value={v[f.key]}
            client={client}
            locked={!!drivenBy}
            bad={!Number.isFinite(v[f.key])}
            onChange={(n) => setField(f.key, n)}
          />
        </div>
      );
    });

  return (
    <main className="ov">
      <style>{VISUALIZER_CSS}</style>

      <h1>Visualizador de producto</h1>
      <p className="sub">
        Medidas en milímetros. Cambia las medidas del cliente o las holguras y
        el plano se actualiza.
      </p>

      <div className="ov-grid">
        <div className="ov-side">
          <section className="ov-panel" aria-label="Datos del pedido y producto">
            <fieldset>
              <legend>Datos del pedido</legend>

              <label className="sel">
                Nombre del cliente *
                <input
                  type="text"
                  className={hasClient ? undefined : "bad"}
                  required
                  aria-invalid={!hasClient}
                  value={order.customerName}
                  onChange={(e) => updateOrder("customerName", e.target.value)}
                  placeholder="Nombre del cliente"
                />
              </label>

              <label className="sel">
                Fecha de pedido
                <input
                  type="date"
                  value={order.orderDate}
                  onChange={(e) => updateOrder("orderDate", e.target.value)}
                />
              </label>

              <label className="sel">
                Fecha de entrega
                <input
                  type="date"
                  value={order.deliveryDate}
                  onChange={(e) => updateOrder("deliveryDate", e.target.value)}
                />
              </label>

              <label className="sel">
                Ubicación
                <input
                  type="text"
                  value={order.location}
                  onChange={(e) => updateOrder("location", e.target.value)}
                  placeholder="Ubicación"
                />
              </label>

              <label className="sel">
                Notas ({order.notes.length}/500)
                <textarea
                  maxLength={500}
                  rows={4}
                  value={order.notes}
                  onChange={(e) => updateOrder("notes", e.target.value)}
                  placeholder="Observaciones del pedido..."
                />
              </label>
            </fieldset>

            <label className="sel">
              Producto
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
              >
                {families.map((fam) => (
                  <optgroup key={fam} label={fam}>
                    {PRODUCTS.filter((p) => p.family === fam).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>

            <fieldset>
              <legend>Medidas del cliente (mm)</legend>
              {renderFields(product.client, true)}
            </fieldset>

            {options && (
              <fieldset>
                <legend>Componentes (catálogo)</legend>
                <label className="sel">
                  Color
                  <select
                    value={selections.color}
                    onChange={(e) => updateSelections({ color: e.target.value })}
                  >
                    {options.colors.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                {options.variants.length > 0 && (
                  <label className="sel">
                    Anclaje
                    <select
                      value={selections.variant ?? ""}
                      onChange={(e) => updateSelections({ variant: e.target.value })}
                    >
                      {options.variants.map((x) => (
                        <option key={x} value={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                )}
                {catalog.slots.map((r) => (
                  <SlotSelect key={r.slot.id} r={r} onChange={(k) => setArticle(r.slot.id, k)} />
                ))}
                {(product.catalog?.extras ?? []).map((x) => (
                  <label className="check" key={x.id}>
                    <input
                      type="checkbox"
                      checked={selections.extras?.includes(x.id) ?? false}
                      onChange={(e) => toggleExtra(x.id, e.target.checked)}
                    />
                    {x.label}
                  </label>
                ))}
              </fieldset>
            )}

            <fieldset>
              <legend>Holguras y márgenes (mm)</legend>
              {renderFields(product.margins, false)}
            </fieldset>

            <div className="ov-actions">
              <button
                type="button"
                className="primary"
                onClick={handleAdd}
                disabled={!canDraw || !hasClient}
              >
                {editingId ? "Guardar cambios" : "Añadir al proyecto"}
              </button>
              {editingId && (
                <button type="button" onClick={cancelEdit}>Cancelar edición</button>
              )}
              <button type="button" onClick={resetValues}>
                Restablecer valores de ejemplo
              </button>
              {!hasClient && (
                <p className="hint">
                  Indica el nombre del cliente para poder añadir productos al proyecto.
                </p>
              )}
            </div>
          </section>

          <ProjectItems
            items={project.items}
            editingId={editingId}
            onEdit={handleEdit}
            onQty={project.setQty}
            onRemove={project.remove}
            onClear={project.clear}
          />

          <button
                type="button"
                onClick={handleShareProject}
                disabled={project.items.length === 0 || isExportingProject}
                title={project.items.length === 0 ? "Añade productos al proyecto primero" : undefined}
              >
                {isExportingProject ? "Generando..." : "Compartir proyecto"}
          </button>
        </div>

        <section aria-label="Plano y resultados">
          <div className="sheetbar">
            <h2>
              {product.family === "Vallas" ? "Valla" : "Puerta"} ·{" "}
              {product.label}
            </h2>

            <div
              style={{
                display: "flex",
                gap: 10,
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <span className={"status " + (checksOk ? "ok" : "bad")}>
                {checksOk ? "OK" : "REVISAR"}
              </span>
            </div>
          </div>

          {!inputsOk && (
            <div className="warn">
              Falta algún valor numérico. Rellena todos los campos para ver el
              plano.
            </div>
          )}

          {inputsOk && !checksOk && (
            <div className="warn">
              Alguna medida resultante es cero o negativa: las holguras no
              caben en el hueco indicado. Revisa los valores.
            </div>
          )}

          {tooMany && (
            <div className="info">
              Plano resumido: se muestran el primer y último tramo con el corte
              intermedio ({o.pt ?? o.v} postes/vanos en total).
            </div>
          )}

          {canDraw && (
            <>
              <div className="sheet" ref={wrapRef}>
                <Drawing v={v} o={o} summarized={tooMany} />
              </div>

              <div className="legend" aria-hidden>
                <span>
                  <i style={{ background: "#cfd6de" }} />
                  Poste / pilar
                </span>
                <span>
                  <i style={{ background: "#dbe7f5" }} />
                  Panel / hoja / malla
                </span>
                <span>
                  <i style={{ background: "#ffe3a3" }} />
                  Holgura
                </span>
              </div>

              <div className="strips">
                {product.strips(v, o).map((st) => (
                  <div className="sheet" key={st.title}>
                    <StripSvg strip={st} />
                  </div>
                ))}
              </div>
            </>
          )}

          {inputsOk && (
            <table>
              <tbody>
                {product.outputs.map((r, index) => (
                  <tr
                    key={`${product.id}-${r.key}-${index}`}
                    className={r.main ? "main" : undefined}
                  >
                    <td>{r.label}</td>
                    <td className="n">{fmt(o[r.key])}</td>
                    <td className="u">{r.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {recipe && <RecipeTable recipe={recipe} />}
        </section>
      </div>
    </main>
  );
}