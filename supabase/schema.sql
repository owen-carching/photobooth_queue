-- ============================================================================
-- "Till Death Do Us Part" — Photobooth Queue Schema for Supabase (PostgreSQL)
-- Fresh installation script (includes v2 queue_settings, analytics & storage).
-- If you already ran v1 earlier, run `supabase/migration_v2_internal_dashboard.sql`.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Main queue_entries table
create table if not exists public.queue_entries (
  id uuid primary key default gen_random_uuid(),
  queue_number integer not null check (queue_number > 0),
  queue_date date not null default current_date,
  registered_time text not null default to_char(now() at time zone 'Asia/Kuala_Lumpur', 'HH12:MI:SS AM'),
  full_name text not null check (char_length(trim(full_name)) >= 1),
  phone_number text not null default '—',
  email text,
  status text not null default 'waiting'
    check (status in ('waiting', 'serving', 'done', 'skipped', 'cancelled')),
  called_at timestamptz,
  completed_at timestamptz,
  recall_count integer not null default 0,
  last_recalled_at timestamptz,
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

-- 4. Event & Display Customizations table (pushed live from internal dashboard)
create table if not exists public.queue_settings (
  id text primary key default 'default',
  event_title text not null default 'Till Death Do Us Part',
  event_subtitle text not null default 'Strike a pose with your one true love...',
  join_subtitle text not null default 'Enter your details to claim your place...',
  qr_cta_text text not null default 'Scan to Claim Your Spot',
  theme_preset text not null default 'romantic-gothic'
    check (theme_preset in ('romantic-gothic', 'corporate-clean', 'midnight-horror', 'golden-gala', 'custom')),
  bg_color_start text not null default '#FDE8EE',
  bg_color_end text not null default '#FAD2DE',
  card_bg_color text not null default '#FFF8FA',
  accent_color text not null default '#9E1B32',
  accent_secondary_color text not null default '#C92A42',
  text_primary_color text not null default '#1D0D13',
  font_preset text not null default 'romantic'
    check (font_preset in ('romantic', 'modern', 'editorial', 'gothic')),
  corner_style text not null default 'roses'
    check (corner_style in ('roses', 'none', 'custom')),
  show_floating_hearts boolean not null default true,
  logo_url text,
  corner_graphic_url text,
  background_image_url text,
  is_open boolean not null default true,
  is_paused boolean not null default false,
  pause_message text not null default 'Brief intermission — photobooth will resume shortly.',
  closed_message text not null default 'Queue sign-ups are currently closed for this session.',
  max_waiting_capacity integer not null default 50 check (max_waiting_capacity >= 0),
  est_minutes_per_session integer not null default 3 check (est_minutes_per_session >= 1),
  phone_requirement text not null default 'required'
    check (phone_requirement in ('required', 'optional', 'hidden')),
  email_requirement text not null default 'hidden'
    check (email_requirement in ('required', 'optional', 'hidden')),
  show_kiosk_staff_button boolean not null default true,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_queue_settings_updated_at on public.queue_settings;
create trigger trg_queue_settings_updated_at
before update on public.queue_settings
for each row
execute function public.set_queue_updated_at();

insert into public.queue_settings (id)
values ('default')
on conflict (id) do nothing;

-- 5. Atomic daily ticket generator (prevents race conditions on simultaneous scans)
create or replace function public.join_queue_today(
  p_full_name text,
  p_phone_number text,
  p_queue_date date default current_date,
  p_email text default null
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
  perform pg_advisory_xact_lock(hashtext('queue_entries_' || p_queue_date::text));

  select coalesce(max(queue_number), 0) + 1
    into v_next_number
    from public.queue_entries
   where queue_date = p_queue_date;

  insert into public.queue_entries (
    queue_number,
    queue_date,
    registered_time,
    full_name,
    phone_number,
    email,
    status
  )
  values (
    v_next_number,
    p_queue_date,
    to_char(now() at time zone 'Asia/Kuala_Lumpur', 'HH12:MI:SS AM'),
    trim(p_full_name),
    coalesce(nullif(trim(p_phone_number), ''), '—'),
    nullif(trim(coalesce(p_email, '')), ''),
    'waiting'
  )
  returning * into v_inserted;

  return v_inserted;
end;
$$;

-- 6. Atomic "Call Next Number" function for Staff / Host controls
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

  update public.queue_entries
     set status = 'done',
         completed_at = coalesce(completed_at, now())
   where queue_date = p_queue_date
     and status = 'serving';

  update public.queue_entries
     set status = 'serving',
         called_at = coalesce(called_at, now())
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

-- 7. Row Level Security (RLS)
alter table public.queue_entries enable row level security;
alter table public.queue_settings enable row level security;

drop policy if exists "Allow public read queue entries" on public.queue_entries;
create policy "Allow public read queue entries"
  on public.queue_entries
  for select
  to anon, authenticated
  using (true);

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

drop policy if exists "Allow public read queue settings" on public.queue_settings;
create policy "Allow public read queue settings"
  on public.queue_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow anon upsert queue settings" on public.queue_settings;
create policy "Allow anon upsert queue settings"
  on public.queue_settings
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Allow anon update queue settings" on public.queue_settings;
create policy "Allow anon update queue settings"
  on public.queue_settings
  for update
  to anon, authenticated
  using (true)
  with check (true);

-- 8. Enable Supabase Realtime on queue_entries & queue_settings
alter table public.queue_entries replica identity full;
alter table public.queue_settings replica identity full;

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

  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'queue_settings'
  ) then
    alter publication supabase_realtime add table public.queue_settings;
  end if;
end;
$$;

-- 9. Public Storage bucket for uploaded logos / corner art / backgrounds
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-assets',
  'event-assets',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif'];

drop policy if exists "Public read event-assets" on storage.objects;
create policy "Public read event-assets"
  on storage.objects
  for select
  to public
  using (bucket_id = 'event-assets');

drop policy if exists "Allow upload event-assets" on storage.objects;
create policy "Allow upload event-assets"
  on storage.objects
  for insert
  to anon, authenticated
  with check (bucket_id = 'event-assets');

drop policy if exists "Allow update event-assets" on storage.objects;
create policy "Allow update event-assets"
  on storage.objects
  for update
  to anon, authenticated
  using (bucket_id = 'event-assets')
  with check (bucket_id = 'event-assets');
