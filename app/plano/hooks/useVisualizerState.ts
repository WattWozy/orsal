import { useState, useMemo, useRef } from "react";
import { PRODUCTS } from "@/domain/catalog";
import { shareOrDownloadProject, type ExportLine } from "@/util/projectExport";
import { renderDrawingSvg } from "../lib/renderDrawingSvg";
import { evaluateProduct } from "@/domain/calculations/evaluateProduct";
import { shareOrDownloadImage } from "@/util/svgExport";
import type { OrderMetadata } from "@/util/orderTypes";
import { useProject } from "./useProject";
import type { CustomLine, LineOverride, Selections } from "@/domain/models/product";
import { defaultSelections, deriveRecipe, resolveCatalog } from "@/domain/recipes/engine";

const DEFAULT_PRODUCT_ID = "rigida-enmarcada";

export function useVisualizerState() {
  const [productId, setProductIdRaw] = useState(
    () => (PRODUCTS.find((p) => p.id === DEFAULT_PRODUCT_ID) ?? PRODUCTS[0]).id
  );

  const [all, setAll] = useState<Record<string, Record<string, number>>>(() =>
    Object.fromEntries(PRODUCTS.map((p) => [p.id, { ...p.defaults }]))
  );

  const [allSelections, setAllSelections] = useState<Record<string, Selections>>(() =>
    Object.fromEntries(PRODUCTS.map((p) => [p.id, defaultSelections(p)]))
  );

  const [isExporting, setIsExporting] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Order details and pieces live in the saved (Supabase) project.
  const project = useProject();
  const order = project.order;
  const [editingId, setEditingId] = useState<string | null>(null);

  const product = PRODUCTS.find((p) => p.id === productId) ?? PRODUCTS[0];
  const rawValues = all[product.id];
  const selections = allSelections[product.id];

  // Catalogue choices fix some inputs (e.g. post width): `v` is what the plano uses.
  const catalog = useMemo(
    () => resolveCatalog(product, rawValues, selections),
    [product, rawValues, selections]
  );
  const v = catalog.values;

  const evaluation = useMemo(() => evaluateProduct(product, v), [product, v]);
  const recipe = useMemo(
    () => deriveRecipe(product, catalog, selections),
    [product, catalog, selections]
  );

  const [isExportingProject, setIsExportingProject] = useState(false);

  // changing product manually leaves edit mode
  const setProductId = (id: string) => {
    setProductIdRaw(id);
    setEditingId(null);
  };

  const setField = (k: string, n: number) =>
    setAll((prev) => ({
      ...prev,
      [product.id]: { ...prev[product.id], [k]: n },
    }));

  const updateSelections = (patch: Partial<Selections>) =>
    setAllSelections((prev) => ({
      ...prev,
      [product.id]: { ...prev[product.id], ...patch },
    }));

  /** key "" = back to the automatic choice. */
  const setArticle = (slotId: string, key: string) =>
    updateSelections({ articles: { ...selections.articles, [slotId]: key } });

  const toggleExtra = (id: string, on: boolean) => {
    const rest = (selections.extras ?? []).filter((x) => x !== id);
    updateSelections({ extras: on ? [...rest, id] : rest });
  };

  /* ---- manual edits to the recipe ---- */

  /** Set one field of a line override; undefined clears it. */
  const overrideLine = <K extends keyof LineOverride>(
    id: string,
    key: K,
    value: LineOverride[K] | undefined
  ) => {
    const current: LineOverride = { ...(selections.overrides?.[id] ?? {}) };
    if (value === undefined) delete current[key];
    else current[key] = value;
    const overrides = { ...(selections.overrides ?? {}) };
    if (Object.keys(current).length) overrides[id] = current;
    else delete overrides[id];
    updateSelections({ overrides });
  };

  const restoreRemovedLines = () =>
    updateSelections({
      overrides: Object.fromEntries(
        Object.entries(selections.overrides ?? {}).flatMap(([id, ov]) => {
          const { removed: _removed, ...rest } = ov;
          return Object.keys(rest).length ? [[id, rest]] : [];
        })
      ),
    });

  const addCustomLine = (line: Omit<CustomLine, "id">) =>
    updateSelections({
      custom: [...(selections.custom ?? []), { ...line, id: crypto.randomUUID() }],
    });

  const updateCustomLine = (id: string, patch: Partial<CustomLine>) =>
    updateSelections({
      custom: (selections.custom ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });

  const removeCustomLine = (id: string) =>
    updateSelections({ custom: (selections.custom ?? []).filter((c) => c.id !== id) });

  const resetValues = () => {
    setAll((prev) => ({
      ...prev,
      [product.id]: { ...product.defaults },
    }));
    setAllSelections((prev) => ({ ...prev, [product.id]: defaultSelections(product) }));
  };

  const updateOrder = (key: keyof OrderMetadata, value: string) =>
    project.setOrder(key, value);

  // Switching projects leaves edit mode: the piece being edited belongs to the old one.
  const openProject = (id: string) => {
    setEditingId(null);
    return project.open(id);
  };
  const newProject = () => {
    setEditingId(null);
    return project.newProject();
  };
  const deleteProject = async (id: string) => {
    if (id === project.id) setEditingId(null);
    await project.deleteProject(id);
  };

  const hasClient = order.customerName.trim().length > 0;

  const handleAdd = () => {
    if (!hasClient) return;
    const payload = {
      productId: product.id,
      values: { ...v },
      ...(product.catalog ? { selections } : {}),
    };
    if (editingId) {
      project.replace(editingId, payload);
      setEditingId(null);
    } else {
      project.add(payload);
    }
  };

  const handleEdit = (id: string) => {
    const item = project.items.find((i) => i.id === id);
    if (!item || !PRODUCTS.some((p) => p.id === item.productId)) return;
    setProductIdRaw(item.productId); // raw: don't clear editingId
    setAll((prev) => ({ ...prev, [item.productId]: { ...item.values } }));
    const p = PRODUCTS.find((x) => x.id === item.productId)!;
    setAllSelections((prev) => ({
      ...prev,
      [item.productId]: item.selections ?? defaultSelections(p),
    }));
    setEditingId(id);
  };

  const cancelEdit = () => setEditingId(null);

  const handleShare = async () => {
    setIsExporting(true);
    try {
      await shareOrDownloadImage(wrapRef.current, product.id, product.label, order);
    } finally {
      setIsExporting(false);
    }
  };

  const exportProject = async (mode: "share" | "download") => {
    setIsExportingProject(true);
    try {
      const lines: ExportLine[] = project.items.flatMap((it) => {
        const p = PRODUCTS.find((x) => x.id === it.productId);
        if (!p) return [];
        const evaluation = evaluateProduct(p, it.values);
        return [{
          product: p,
          values: it.values,
          quantity: it.quantity,
          evaluation,
          drawing: evaluation.canDraw ? renderDrawingSvg(p, it.values, evaluation) : null,
        }];
      });
      await shareOrDownloadProject(lines, order, mode);
    } finally {
      setIsExportingProject(false);
    }
  };
  const handleShareProject = () => exportProject("share");
  const handleDownloadProject = () => exportProject("download");

  return {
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
    recipeEdits: {
      overrideLine,
      restoreRemovedLines,
      addCustomLine,
      updateCustomLine,
      removeCustomLine,
    },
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
  };
}