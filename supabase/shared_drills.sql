-- Martsa! Cloud QR Share Table (Supabase Postgres)
-- Run this SQL once in your Supabase SQL Editor, then add
-- VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your .env file.

create table if not exists public.shared_drills (
  id text primary key,
  show_name text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  constraint shared_drills_payload_size check (octet_length(payload::text) <= 524288)
);

create index if not exists shared_drills_created_at_idx
  on public.shared_drills (created_at desc);

alter table public.shared_drills enable row level security;

-- Allow anyone with the short share link / QR code to read a published drill
drop policy if exists "Public can read shared drills" on public.shared_drills;
create policy "Public can read shared drills"
  on public.shared_drills
  for select
  to anon, authenticated
  using (true);

-- Allow directors to publish a new read-only snapshot (no overwrite/delete by anon)
drop policy if exists "Public can publish shared drills" on public.shared_drills;
create policy "Public can publish shared drills"
  on public.shared_drills
  for insert
  to anon, authenticated
  with check (char_length(id) between 6 and 24);

grant select, insert on public.shared_drills to anon, authenticated;
