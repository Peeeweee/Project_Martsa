-- Martsa! Live Student QR Attendance Check-In & Set Mastery Sync
-- Enables students scanning their QR code on mobile phones (04 Player POV)
-- to tap "I'm Here Today ✓" and "Got It! ✓", updating the Director's
-- Rehearsal Readiness % dashboard live across devices.

create table if not exists public.rehearsal_checkins (
  id uuid primary key default gen_random_uuid(),
  drill_key text not null check (char_length(drill_key) between 2 and 160),
  performer_code text not null check (char_length(performer_code) between 1 and 32),
  is_present boolean not null default true,
  mastered_set_ids text[] not null default '{}',
  updated_at timestamptz not null default now(),
  unique (drill_key, performer_code)
);

create index if not exists idx_rehearsal_checkins_drill_key
  on public.rehearsal_checkins (drill_key);

-- Expose explicitly to Data API roles (required on projects without auto-grant)
grant select, insert, update on public.rehearsal_checkins to anon, authenticated;

-- Enable Row-Level Security
alter table public.rehearsal_checkins enable row level security;

-- Students on mobile QR links (anon) & signed-in Directors (authenticated)
-- can read and upsert check-in rows scoped by valid drill_key + performer_code.
drop policy if exists "rehearsal_checkins_select" on public.rehearsal_checkins;
create policy "rehearsal_checkins_select"
  on public.rehearsal_checkins
  for select
  to anon, authenticated
  using (char_length(drill_key) >= 2);

drop policy if exists "rehearsal_checkins_insert" on public.rehearsal_checkins;
create policy "rehearsal_checkins_insert"
  on public.rehearsal_checkins
  for insert
  to anon, authenticated
  with check (char_length(drill_key) >= 2 and char_length(performer_code) >= 1);

drop policy if exists "rehearsal_checkins_update" on public.rehearsal_checkins;
create policy "rehearsal_checkins_update"
  on public.rehearsal_checkins
  for update
  to anon, authenticated
  using (char_length(drill_key) >= 2)
  with check (char_length(drill_key) >= 2 and char_length(performer_code) >= 1);

-- Enable Supabase Realtime replication for live multi-device updates
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'rehearsal_checkins'
  ) then
    alter publication supabase_realtime add table public.rehearsal_checkins;
  end if;
end $$;
