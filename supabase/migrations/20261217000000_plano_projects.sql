-- Plano: saved projects, readable and writable only by staff.
-- Run once in the Supabase SQL editor (or `supabase db push`).

-- ── Staff allowlist ───────────────────────────────────────────────
-- Being signed in is not enough: the user must also be listed here.
-- Add someone after creating them in Authentication → Users:
--   insert into public.staff (user_id)
--   select id from auth.users where email = 'persona@ejemplo.com';
create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.staff enable row level security;
revoke all on public.staff from anon, authenticated;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff where user_id = auth.uid());
$$;

revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

-- ── Projects ──────────────────────────────────────────────────────
-- Order details are columns (to list and search); the pieces are the
-- app's ProjectItem[] as JSON, so new item fields need no migration.
create table if not exists public.plano_projects (
  id            uuid primary key default gen_random_uuid(),
  customer_name text not null default '',
  location      text not null default '',
  order_date    date,
  delivery_date date,
  notes         text not null default '' check (char_length(notes) <= 500),
  items         jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  item_count    integer generated always as (jsonb_array_length(items)) stored,
  created_by    uuid references auth.users (id) on delete set null default auth.uid(),
  updated_by    uuid references auth.users (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists plano_projects_updated_at_idx
  on public.plano_projects (updated_at desc);

create or replace function public.plano_projects_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  return new;
end;
$$;

drop trigger if exists plano_projects_touch on public.plano_projects;
create trigger plano_projects_touch
  before insert or update on public.plano_projects
  for each row execute function public.plano_projects_touch();

alter table public.plano_projects enable row level security;

revoke all on public.plano_projects from anon;
grant select, insert, update, delete on public.plano_projects to authenticated;

drop policy if exists "staff read"   on public.plano_projects;
drop policy if exists "staff insert" on public.plano_projects;
drop policy if exists "staff update" on public.plano_projects;
drop policy if exists "staff delete" on public.plano_projects;

create policy "staff read"   on public.plano_projects for select to authenticated using (public.is_staff());
create policy "staff insert" on public.plano_projects for insert to authenticated with check (public.is_staff());
create policy "staff update" on public.plano_projects for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff delete" on public.plano_projects for delete to authenticated using (public.is_staff());
