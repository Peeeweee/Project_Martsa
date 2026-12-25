-- ============================================================================
-- Martsa! Studio — Private Per-User Drills Vault & Revocable Student POV Share
-- Run this once in your Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Private Per-User Drills Table (100% Private by Default)
create table if not exists public.user_drills (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  local_drill_id text not null,
  band_name text not null default '',
  show_name text not null default 'Untitled Band Drill',
  purpose text not null default 'competition',
  payload jsonb not null,
  is_shared boolean not null default false,
  share_code text unique,
  share_pin_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, local_drill_id)
);

create index if not exists idx_user_drills_owner_id on public.user_drills (owner_id);
create index if not exists idx_user_drills_share_code on public.user_drills (share_code) where is_shared = true;

-- 2. Strict Row-Level Security (RLS) — Nobody can EVER read or modify another user's drills!
alter table public.user_drills enable row level security;

drop policy if exists "user_drills_select_own" on public.user_drills;
create policy "user_drills_select_own"
  on public.user_drills
  for select
  to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "user_drills_insert_own" on public.user_drills;
create policy "user_drills_insert_own"
  on public.user_drills
  for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "user_drills_update_own" on public.user_drills;
create policy "user_drills_update_own"
  on public.user_drills
  for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "user_drills_delete_own" on public.user_drills;
create policy "user_drills_delete_own"
  on public.user_drills
  for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- Explicit table grants for authenticated users (RLS still enforces owner_id = auth.uid())
revoke all on public.user_drills from anon;
grant select, insert, update, delete on public.user_drills to authenticated;

-- 3. Safe Read-Only Student POV Lookup RPC (only returns drills explicitly marked is_shared = true!)
-- Never exposes owner_id, never returns private drills, and verifies optional 4-digit rehearsal PIN.
create or replace function public.get_shared_drill_by_code(
  p_code text,
  p_pin text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  rec record;
begin
  select show_name, band_name, payload, share_pin_hash
  into rec
  from public.user_drills
  where share_code = p_code
    and is_shared = true
  limit 1;

  if not found then
    return null;
  end if;

  if rec.share_pin_hash is not null and rec.share_pin_hash <> '' then
    if p_pin is null or encode(digest(p_pin, 'sha256'), 'hex') <> rec.share_pin_hash then
      return jsonb_build_object('pin_required', true);
    end if;
  end if;

  return jsonb_build_object(
    'pin_required', false,
    'band_name', rec.band_name,
    'show_name', rec.show_name,
    'payload', rec.payload
  );
end;
$$;

grant execute on function public.get_shared_drill_by_code(text, text) to anon, authenticated;
