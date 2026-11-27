-- ============================================================================
-- "Till Death Do Us Part" — Photobooth Queue Schema for Supabase (PostgreSQL)
-- Run this entire script in the Supabase SQL Editor.
-- ============================================================================

-- Enable UUID generation if not already enabled
create extension if not exists "pgcrypto";

-- 1. Main queue_entries table
create table if not exists public.queue_entries (
  id uuid primary key default gen_random_uuid(),
  queue_number integer not null check (queue_number > 0),
  queue_date date not null default current_date,
  registered_time text not null default to_char(now() at time zone 'Asia/Kuala_Lumpur', 'HH12:MI:SS AM'),
  full_name text not null check (char_length(trim(full_name)) >= 1),
  phone_number text not null check (char_length(trim(phone_number)) >= 5),
  status text not null default 'waiting'
    check (status in ('waiting', 'serving', 'done', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Prevents duplicate queue numbers on the same date
  constraint queue_entries_date_number_unique unique (queue_date, queue_number)
);

-- 2. Helpful indexes for fast lookups on iPad display, live tickets, and CSV export
create index if not exists idx_queue_entries_date_status
  on public.queue_entries (queue_date, status, queue_number);

create index if not exists idx_queue_entries_date_number_desc
  on public.queue_entries (queue_date, queue_number desc);

-- 3. Auto-maintain updated_at timestamp on row updates
create or replace function public.set_queue_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_queue_entries_updated_at on public.queue_entries;
create trigger trg_queue_entries_updated_at
before update on public.queue_entries
for each row
execute function public.set_queue_updated_at();

-- 4. Atomic daily ticket generator (prevents race conditions on simultaneous scans)
-- Uses a transaction-scoped advisory lock keyed on queue_date so concurrent joins
-- always receive strictly sequential numbers (#1, #2, #3...) and reset cleanly by date.
create or replace function public.join_queue_today(
  p_full_name text,
  p_phone_number text,
  p_queue_date date default current_date
)
returns public.queue_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_number integer;
  v_inserted public.queue_entries;
begin
  -- Serialize ticket number assignment per queue_date within this transaction
  perform pg_advisory_xact_lock(hashtext('queue_entries_' || p_queue_date::text));

  select coalesce(max(queue_number), 0) + 1
    into v_next_number
    from public.queue_entries
   where queue_date = p_queue_date;

  insert into public.queue_entries (
    queue_number,
    queue_date,
    full_name,
    phone_number,
    status
  )
  values (
    v_next_number,
    p_queue_date,
    trim(p_full_name),
    trim(p_phone_number),
    'waiting'
  )
  returning * into v_inserted;

  return v_inserted;
end;
$$;

-- 5. Atomic "Call Next Number" function for Staff / Host controls
-- Marks any currently 'serving' row for the date as 'done', then promotes
-- the lowest 'waiting' queue_number to 'serving'.
create or replace function public.call_next_queue_entry(
  p_queue_date date default current_date
)
returns public.queue_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next public.queue_entries;
begin
  perform pg_advisory_xact_lock(hashtext('queue_entries_' || p_queue_date::text));

  -- Complete any currently serving guest(s) for today
  update public.queue_entries
     set status = 'done'
   where queue_date = p_queue_date
     and status = 'serving';

  -- Promote the next waiting guest in line
  update public.queue_entries
     set status = 'serving'
   where id = (
     select id
       from public.queue_entries
      where queue_date = p_queue_date
        and status = 'waiting'
      order by queue_number asc
      limit 1
      for update skip locked
   )
  returning * into v_next;

  return v_next;
end;
$$;

-- 6. Row Level Security (RLS)
alter table public.queue_entries enable row level security;

-- Allow clients (iPad display & mobile /ticket view) to subscribe to Realtime updates
drop policy if exists "Allow public read queue entries" on public.queue_entries;
create policy "Allow public read queue entries"
  on public.queue_entries
  for select
  to anon, authenticated
  using (true);

-- Allow API routes using the anon key to insert/update/delete when SUPABASE_SERVICE_ROLE_KEY
-- is not configured. For stricter production security, set SUPABASE_SERVICE_ROLE_KEY in Vercel
-- and remove the three write policies below so writes only occur via server API routes.
drop policy if exists "Allow anon insert queue entries" on public.queue_entries;
create policy "Allow anon insert queue entries"
  on public.queue_entries
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Allow anon update queue entries" on public.queue_entries;
create policy "Allow anon update queue entries"
  on public.queue_entries
  for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow anon delete queue entries" on public.queue_entries;
create policy "Allow anon delete queue entries"
  on public.queue_entries
  for delete
  to anon, authenticated
  using (true);

-- 7. Enable Supabase Realtime on queue_entries
alter table public.queue_entries replica identity full;

do $$
begin
  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'queue_entries'
  ) then
    alter publication supabase_realtime add table public.queue_entries;
  end if;
end;
$$;
