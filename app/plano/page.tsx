"use client";

import type { Field } from "@/domain/models/product";
import {ProjectItems} from "@/components/ProjectItems";
import { PRODUCTS } from "@/domain/catalog";
import { getProductDrawing } from "./renderers";
import { useVisualizerState } from "./hooks/useVisualizerState";
import { VISUALIZER_CSS } from "@/util/visualizerStyles";
import { StripSvg, fmt } from "@/lib/scene";
import { catalogOptions, type ResolvedSlot } from "@/domain/recipes/engine";
import { RecipeTable } from "./components/RecipeTable";
import { Login } from "./components/Login";
import { ProjectPicker } from "./components/ProjectPicker";
import { useSession } from "./hooks/useSession";
import type { SaveStatus } from "./hooks/useProject";
import { useState } from "react";

const STATUS_TEXT: Record<SaveStatus, string> = {
  loading: "Cargando...",
  idle: "Sin guardar · escribe el cliente",
  pending: "Cambios sin guardar",
  saving: "Guardando...",
  saved: "Guardado",
  error: "Error al guardar",
};

export default function PlanoPage() {
  const { session, configError, signOut } = useSession();

  if (session === undefined)
    return (
      <main className="ov">
        <style>{VISUALIZER_CSS}</style>
        <p className="muted">Cargando...</p>
      </main>
    );

  if (!session)
    return (
      <main className="ov">
        <style>{VISUALIZER_CSS}</style>
        <h1>Visualizador de producto</h1>
        <Login configError={configError} />
      </main>
    );

  return (
    <ProductVisualizer
      // remount per user, so one user's open project never leaks to the next
      key={session.user.id}
      email={session.user.email ?? ""}
      onSignOut={signOut}
    />
  );
}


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

function ProductVisualizer({
  email,
  onSignOut,
}: {
  email: string;
  onSignOut: () => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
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
    recipeEdits,
    wrapRef,
    isExporting,
    setField,
    resetValues,
    handleShare,
    isExportingProject,
    hasClient,
    handleShareProject,
    handleDownloadProject,
    project,
    openProject,
    newProject,
    deleteProject,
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

  const units = project.items.reduce((n, i) => n + i.quantity, 0);
  const editingIndex = editingId
    ? project.items.findIndex((i) => i.id === editingId)
    : -1;

  return (
    <main className="ov">
      <style>{VISUALIZER_CSS}</style>

      <h1>Visualizador de producto</h1>
      <p className="sub">
        Medidas en milímetros. Rellena los datos del proyecto, configura cada
        pieza y añádela al proyecto.
      </p>

      <div className="ov-bar">
        <div className="ov-bar-actions">
          <button type="button" onClick={() => setPickerOpen((o) => !o)} aria-expanded={pickerOpen}>
            Proyectos guardados
          </button>
          <button type="button" onClick={() => { setPickerOpen(false); newProject(); }}>
            Nuevo proyecto
          </button>
          <span className={"save-status " + project.status} role="status">
            {STATUS_TEXT[project.status]}
            {project.status === "error" && (
              <>
                {" · "}
                <button type="button" className="link" onClick={() => project.save()}>
                  Reintentar
                </button>
              </>
            )}
          </span>
        </div>
        <div className="ov-bar-actions">
          <span className="muted">{email}</span>
          <button type="button" onClick={onSignOut}>Salir</button>
        </div>
      </div>

      {project.error && <p className="login-error">{project.error}</p>}

      {pickerOpen && (
        <ProjectPicker
          currentId={project.id}
          onOpen={(id) => { setPickerOpen(false); openProject(id); }}
          onDelete={deleteProject}
          onClose={() => setPickerOpen(false)}
        />
      )}

      {/* ── Proyecto: datos del pedido + piezas ─────────────────────── */}
      <section
        className="ov-card ov-projcard"
        aria-label="Proyecto"
        aria-busy={project.status === "loading"}
        inert={project.status === "loading"}
      >
        <div className="card-head">
          <h2>
            Proyecto
            {order.customerName.trim() && <span> · {order.customerName.trim()}</span>}
          </h2>
          <div className="card-head-actions">
            <span className="muted">
              {project.items.length} {project.items.length === 1 ? "pieza" : "piezas"} ·{" "}
              {units} {units === 1 ? "ud." : "uds."}
            </span>
            <button
              type="button"
              className="primary"
              onClick={handleShareProject}
              disabled={project.items.length === 0 || isExportingProject}
              title={project.items.length === 0 ? "Añade productos al proyecto primero" : undefined}
            >
              {isExportingProject ? "Generando..." : "Compartir proyecto"}
            </button>
            <button
              type="button"
              onClick={handleDownloadProject}
              disabled={project.items.length === 0 || isExportingProject}
              title={project.items.length === 0 ? "Añade productos al proyecto primero" : "Descargar PNG del proyecto"}
            >
              Descargar
            </button>
          </div>
        </div>

        <div className="order-grid">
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
            Ubicación
            <input
              type="text"
              value={order.location}
              onChange={(e) => updateOrder("location", e.target.value)}
              placeholder="Ubicación"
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
        </div>

        <details className="order-notes" open={order.notes.length > 0 || undefined}>
          <summary>Notas ({order.notes.length}/500)</summary>
          <textarea
            maxLength={500}
            rows={3}
            value={order.notes}
            onChange={(e) => updateOrder("notes", e.target.value)}
            placeholder="Observaciones del pedido..."
          />
        </details>

        <ProjectItems
          items={project.items}
          editingId={editingId}
          onEdit={handleEdit}
          onQty={project.setQty}
          onRemove={project.remove}
          onClear={project.clear}
        />
      </section>

      {/* ── Pieza: editor (orden de relleno) + plano/costes ─────────── */}
      <div className="ov-grid">
        <div className="ov-side">
          <section className="ov-card ov-panel" aria-label="Configurar pieza">
            <div className="card-head">
              <h2>
                {editingId
                  ? `Editando pieza ${editingIndex + 1}`
                  : "Nueva pieza"}
              </h2>
              {editingId && (
                <button type="button" onClick={cancelEdit}>Cancelar</button>
              )}
            </div>

            <label className="sel">
              <span className="step-l"><b className="step">1</b>Producto</span>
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
              <legend><b className="step">2</b>Medidas del cliente (mm)</legend>
              {renderFields(product.client, true)}
            </fieldset>

            <fieldset>
              <legend><b className="step">3</b>Holguras y márgenes (mm)</legend>
              {renderFields(product.margins, false)}
            </fieldset>

            {options && (
              <fieldset>
                <legend><b className="step">4</b>Componentes (catálogo)</legend>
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

            <div className="ov-actions">
              <button
                type="button"
                className="primary"
                onClick={handleAdd}
                disabled={!canDraw || !hasClient}
              >
                {editingId ? "Guardar cambios" : "Añadir al proyecto"}
              </button>
              <button type="button" onClick={resetValues}>
                Restablecer valores de ejemplo
              </button>
              {!hasClient && (
                <p className="hint">
                  Indica el nombre del cliente (arriba) para poder añadir productos al proyecto.
                </p>
              )}
            </div>
          </section>
        </div>
        <section className="ov-main" aria-label="Plano y resultados">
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

          {recipe && <RecipeTable recipe={recipe} edits={recipeEdits} />}
        </section>
      </div>
    </main>
  );
}