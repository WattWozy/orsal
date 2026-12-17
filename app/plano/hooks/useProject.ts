"use client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { ProjectItem, ProjectAction } from "@/domain/models/project";
import type { OrderMetadata } from "@/util/orderTypes";
import { localDateValue } from "@/util/dateHelpers";
import {
  deleteProject as deleteRow,
  isPermissionError,
  loadProject,
  saveProject,
  type SavedProject,
} from "../lib/projectsRepo";

/** Id of the project open in this browser, to reopen it after a reload. */
const CURRENT_KEY = "orsal:project:current";
/** Pre-Supabase single project, imported once into a new saved project. */
const LEGACY_KEY = "orsal:project:v1";
const SAVE_DELAY_MS = 800;

export type SaveStatus = "loading" | "idle" | "pending" | "saving" | "saved" | "error";

const sig = (item: Omit<ProjectItem, "id" | "quantity">) =>
  item.productId +
  "|" +
  Object.keys(item.values).sort().map((k) => `${k}=${item.values[k]}`).join(",") +
  "|" +
  stableStringify(item.selections ?? null);

/** JSON with sorted object keys, so equal selections give equal strings. */
function stableStringify(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(stableStringify).join(",")}]`;
  if (x && typeof x === "object")
    return `{${Object.keys(x)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify((x as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(x) ?? "null";
}

// Items saved before the frame profile was split into horizontal/vertical.
function migrate(item: ProjectItem): ProjectItem {
  const { m, ...rest } = item.values;
  if (m == null || rest.mh != null) return item;
  return { ...item, values: { ...rest, mh: m, mv: m } };
}

function itemsReducer(state: ProjectItem[], a: ProjectAction): ProjectItem[] {
  switch (a.type) {
    case "hydrate":
      return a.items.map(migrate);
    case "add": {
      const s = sig(a.item);
      const existing = state.find((i) => sig(i) === s);
      const qty = a.quantity ?? 1;
      if (existing)
        return state.map((i) =>
          i.id === existing.id ? { ...i, quantity: i.quantity + qty } : i
        );
      return [...state, { ...a.item, id: crypto.randomUUID(), quantity: qty }];
    }
    case "replace":
      return state.map((i) => (i.id === a.id ? { ...i, ...a.item } : i));
    case "setQty":
      return a.quantity < 1
        ? state.filter((i) => i.id !== a.id)
        : state.map((i) => (i.id === a.id ? { ...i, quantity: a.quantity } : i));
    case "remove":
      return state.filter((i) => i.id !== a.id);
    case "clear":
      return [];
  }
}

/* ── project = order details + items; `rev` counts user edits ───────── */

type State = SavedProject & { rev: number };

type Action =
  | { type: "open"; project: SavedProject }
  | { type: "order"; key: keyof OrderMetadata; value: string }
  | { type: "items"; action: ProjectAction };

function reducer(state: State, a: Action): State {
  switch (a.type) {
    case "open":
      return { ...a.project, items: a.project.items.map(migrate), rev: 0 };
    case "order":
      if (state.order[a.key] === a.value) return state;
      return { ...state, order: { ...state.order, [a.key]: a.value }, rev: state.rev + 1 };
    case "items": {
      const items = itemsReducer(state.items, a.action);
      return items === state.items ? state : { ...state, items, rev: state.rev + 1 };
    }
  }
}

const blankOrder = (): OrderMetadata => ({
  orderDate: "",
  deliveryDate: "",
  customerName: "",
  location: "",
  notes: "",
});

const emptyProject = (): SavedProject => ({
  id: crypto.randomUUID(),
  order: { ...blankOrder(), orderDate: localDateValue() },
  items: [],
});

function readLegacyItems(): ProjectItem[] {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const errorMessage = (e: unknown) =>
  isPermissionError(e)
    ? "Tu usuario no tiene acceso a los proyectos (no está en la lista de personal)."
    : e instanceof Error
      ? e.message
      : typeof e === "object" && e && "message" in e
        ? String((e as { message: unknown }).message)
        : "Error desconocido";

export function useProject() {
  const [state, dispatch] = useReducer(reducer, {
    id: "",
    order: blankOrder(),
    items: [],
    rev: 0,
  });
  const [status, setStatus] = useState<SaveStatus>("loading");
  const [error, setError] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  /** The last revision written (or loaded), per project id. */
  const saved = useRef<{ id: string; rev: number }>({ id: "", rev: 0 });
  /** Projects that already have a row, so emptying them is still saved. */
  const persisted = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Writes run one after another, never overlapping. */
  const chain = useRef<Promise<void>>(Promise.resolve());

  const isSaved = (s: State) => saved.current.id === s.id && saved.current.rev === s.rev;
  const worthSaving = (s: State) =>
    persisted.current.has(s.id) || s.order.customerName.trim() !== "" || s.items.length > 0;

  const flush = useCallback((): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    chain.current = chain.current.then(async () => {
      const snap = stateRef.current;
      if (!snap.id || isSaved(snap) || !worthSaving(snap)) return;
      setStatus("saving");
      try {
        await saveProject(snap);
        saved.current = { id: snap.id, rev: snap.rev };
        persisted.current.add(snap.id);
        try {
          localStorage.setItem(CURRENT_KEY, snap.id);
          localStorage.removeItem(LEGACY_KEY);
        } catch {}
        setError(null);
        // Edits made while the request was in flight are already rescheduled.
        setStatus(isSaved(stateRef.current) ? "saved" : "pending");
      } catch (e) {
        setError(errorMessage(e));
        setStatus("error");
      }
    });
    return chain.current;
  }, []);

  const open = useCallback((project: SavedProject, { stored }: { stored: boolean }) => {
    dispatch({ type: "open", project });
    // rev -1: an imported legacy project is unsaved from the start.
    saved.current = { id: project.id, rev: stored ? 0 : -1 };
    if (stored) persisted.current.add(project.id);
    try {
      if (stored) localStorage.setItem(CURRENT_KEY, project.id);
      else localStorage.removeItem(CURRENT_KEY);
    } catch {}
    setError(null);
    setStatus(stored ? "saved" : "idle");
  }, []);

  // First load: reopen the last project, else import the old local one, else start empty.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let id: string | null = null;
      try { id = localStorage.getItem(CURRENT_KEY); } catch {}
      if (id) {
        try {
          const p = await loadProject(id);
          if (cancelled) return;
          if (p) return open(p, { stored: true });
        } catch (e) {
          if (cancelled) return;
          setError(errorMessage(e));
        }
      }
      if (cancelled) return;
      const legacy = readLegacyItems();
      if (legacy.length) open({ ...emptyProject(), items: legacy }, { stored: false });
      else open(emptyProject(), { stored: false });
    })();
    return () => { cancelled = true; };
  }, [open]);

  // Autosave a moment after the last edit.
  useEffect(() => {
    if (!state.id || status === "loading" || isSaved(state) || !worthSaving(state)) return;
    setStatus((s) => (s === "saving" ? s : "pending"));
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, flush]);

  // Warn before closing the tab with unsaved edits.
  useEffect(() => {
    const unsaved = status === "pending" || status === "saving" || status === "error";
    if (!unsaved) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [status]);

  const openById = useCallback(async (id: string) => {
    await flush();
    setStatus("loading");
    try {
      const p = await loadProject(id);
      if (p) return open(p, { stored: true });
      setError("Ese proyecto ya no existe.");
    } catch (e) {
      setError(errorMessage(e));
    }
    // Couldn't switch: stay on the current project.
    const cur = stateRef.current;
    setStatus(!isSaved(cur) ? "error" : persisted.current.has(cur.id) ? "saved" : "idle");
  }, [flush, open]);

  const newProject = useCallback(async () => {
    await flush();
    open(emptyProject(), { stored: false });
  }, [flush, open]);

  const remove = useCallback(async (id: string) => {
    const isCurrent = id === stateRef.current.id;
    if (isCurrent) {
      // Drop pending edits of the project being deleted instead of saving them.
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      saved.current = { id, rev: stateRef.current.rev };
    }
    const done = chain.current.then(() => deleteRow(id));
    chain.current = done.catch(() => {}); // a failed delete must not block later saves
    await done;
    persisted.current.delete(id);
    if (isCurrent) open(emptyProject(), { stored: false });
  }, [open]);

  const { items, order } = state;
  return {
    id: state.id,
    order,
    items,
    status,
    error,
    totalUnits: items.reduce((n, i) => n + i.quantity, 0),
    setOrder: (key: keyof OrderMetadata, value: string) =>
      dispatch({ type: "order", key, value }),
    add: (item: Omit<ProjectItem, "id" | "quantity">, quantity?: number) =>
      dispatch({ type: "items", action: { type: "add", item, quantity } }),
    replace: (id: string, item: Omit<ProjectItem, "id" | "quantity">) =>
      dispatch({ type: "items", action: { type: "replace", id, item } }),
    setQty: (id: string, quantity: number) =>
      dispatch({ type: "items", action: { type: "setQty", id, quantity } }),
    remove: (id: string) => dispatch({ type: "items", action: { type: "remove", id } }),
    clear: () => dispatch({ type: "items", action: { type: "clear" } }),
    save: flush,
    open: openById,
    newProject,
    deleteProject: remove,
  };
}
