import { getSupabase } from "@/lib/supabase";
import type { ProjectItem } from "@/domain/models/project";
import type { OrderMetadata } from "@/util/orderTypes";

const TABLE = "plano_projects";

export type SavedProject = {
  id: string;
  order: OrderMetadata;
  items: ProjectItem[];
};

export type ProjectSummary = {
  id: string;
  customerName: string;
  location: string;
  orderDate: string;
  itemCount: number;
  updatedAt: string;
};

type Row = {
  id: string;
  customer_name: string;
  location: string;
  order_date: string | null;
  delivery_date: string | null;
  notes: string;
  items: ProjectItem[];
  item_count: number;
  updated_at: string;
};

/** Postgres error raised when RLS refuses the row: signed in, but not staff. */
export const isPermissionError = (e: unknown) =>
  !!e && typeof e === "object" && "code" in e && (e as { code: string }).code === "42501";

const fromRow = (r: Row): SavedProject => ({
  id: r.id,
  order: {
    customerName: r.customer_name,
    location: r.location,
    orderDate: r.order_date ?? "",
    deliveryDate: r.delivery_date ?? "",
    notes: r.notes,
  },
  items: Array.isArray(r.items) ? r.items : [],
});

export async function listProjects(): Promise<ProjectSummary[]> {
  const { data, error } = await getSupabase()
    .from(TABLE)
    .select("id, customer_name, location, order_date, item_count, updated_at")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data as Row[]).map((r) => ({
    id: r.id,
    customerName: r.customer_name,
    location: r.location,
    orderDate: r.order_date ?? "",
    itemCount: r.item_count,
    updatedAt: r.updated_at,
  }));
}

/** null when the project doesn't exist (or isn't visible to this user). */
export async function loadProject(id: string): Promise<SavedProject | null> {
  const { data, error } = await getSupabase()
    .from(TABLE)
    .select("id, customer_name, location, order_date, delivery_date, notes, items")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? fromRow(data as Row) : null;
}

export async function saveProject(p: SavedProject): Promise<void> {
  const { error } = await getSupabase()
    .from(TABLE)
    .upsert({
      id: p.id,
      customer_name: p.order.customerName,
      location: p.order.location,
      order_date: p.order.orderDate || null,
      delivery_date: p.order.deliveryDate || null,
      notes: p.order.notes,
      items: p.items,
    });
  if (error) throw error;
}

export async function deleteProject(id: string): Promise<void> {
  const { error } = await getSupabase().from(TABLE).delete().eq("id", id);
  if (error) throw error;
}
