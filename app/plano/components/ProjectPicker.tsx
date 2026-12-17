"use client";
import { useEffect, useState } from "react";
import { formatDate } from "@/util/dateHelpers";
import { listProjects, type ProjectSummary } from "../lib/projectsRepo";

const updatedFmt = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "short",
  timeStyle: "short",
});

export function ProjectPicker({
  currentId,
  onOpen,
  onDelete,
  onClose,
}: {
  currentId: string;
  onOpen: (id: string) => void;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const refresh = () =>
    listProjects()
      .then((p) => { setProjects(p); setError(null); })
      .catch((e) => setError(e?.message ?? "No se pudo cargar la lista."));

  useEffect(() => { refresh(); }, []);

  const del = async (p: ProjectSummary) => {
    const name = p.customerName.trim() || "sin cliente";
    if (!confirm(`¿Eliminar el proyecto «${name}»? No se puede deshacer.`)) return;
    try {
      await onDelete(p.id);
      setProjects((list) => list?.filter((x) => x.id !== p.id) ?? null);
    } catch (e) {
      setError((e as { message?: string })?.message ?? "No se pudo eliminar.");
    }
  };

  const q = query.trim().toLowerCase();
  const shown = (projects ?? []).filter(
    (p) => !q || `${p.customerName} ${p.location}`.toLowerCase().includes(q)
  );

  return (
    <div className="picker" role="region" aria-label="Proyectos guardados">
      <div className="picker-head">
        <input
          type="search"
          placeholder="Buscar por cliente o ubicación"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <button type="button" onClick={onClose}>Cerrar</button>
      </div>

      {error && <p className="login-error">{error}</p>}

      {projects === null ? (
        <p className="muted">Cargando...</p>
      ) : shown.length === 0 ? (
        <p className="muted">
          {projects.length ? "Ningún proyecto coincide." : "Aún no hay proyectos guardados."}
        </p>
      ) : (
        <ul className="picker-list">
          {shown.map((p) => (
            <li key={p.id} className={p.id === currentId ? "current" : undefined}>
              <button type="button" className="picker-open" onClick={() => onOpen(p.id)}>
                <b>{p.customerName.trim() || "Sin cliente"}</b>
                <span className="muted">
                  {[p.location, p.orderDate && `pedido ${formatDate(p.orderDate)}`,
                    `${p.itemCount} ${p.itemCount === 1 ? "pieza" : "piezas"}`]
                    .filter(Boolean).join(" · ")}
                </span>
                <span className="muted">
                  Modificado {updatedFmt.format(new Date(p.updatedAt))}
                </span>
              </button>
              <button type="button" className="proj-del" aria-label="Eliminar proyecto"
                onClick={() => del(p)}>✕</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
