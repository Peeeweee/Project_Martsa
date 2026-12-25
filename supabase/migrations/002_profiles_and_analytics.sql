-- ============================================================================
-- Martsa! Studio — User Profiles, Tamper-Proof Plan Tiers & Usage Analytics
-- Run this right after 001_private_drills.sql in Supabase SQL Editor
-- ============================================================================

-- 1. User Profiles & Subscription Plan Tiers (`free` | `pro` | `corps`)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  band_name text not null default '',
  plan text not null default 'free' check (plan in ('free', 'pro', 'corps')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

revoke all on public.profiles from anon;
grant select, update on public.profiles to authenticated;

-- Prevent clients from tampering with their own `plan` column (only backend/service_role can upgrade!)
create or replace function public.protect_profile_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.plan is distinct from old.plan and current_setting('request.jwt.claim.role', true) <> 'service_role' then
    new.plan := old.plan;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_plan on public.profiles;
create trigger trg_protect_profile_plan
  before update on public.profiles
  for each row
  execute function public.protect_profile_plan();

-- Auto-create a `profiles` row whenever a new user signs up
create or replace function public.handle_new_martsa_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, plan)
  values (new.id, new.email, 'free')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_martsa on auth.users;
create trigger on_auth_user_created_martsa
  after insert on auth.users
  for each row
  execute function public.handle_new_martsa_user();

-- 2. Privacy-Safe Usage Events Table (Monitor active bands, drills synced & feature usage!)
create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  event_name text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_usage_events_user_id on public.usage_events (user_id);
create index if not exists idx_usage_events_created_at on public.usage_events (created_at desc);

alter table public.usage_events enable row level security;

drop policy if exists "usage_events_insert_own" on public.usage_events;
create policy "usage_events_insert_own"
  on public.usage_events
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- Regular users cannot read anyone else's analytics; view all metrics in Supabase Dashboard!
revoke all on public.usage_events from anon;
grant insert on public.usage_events to authenticated;
