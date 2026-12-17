-- ============================================================================
-- Migration v2: Internal Dashboard (friday-v3) Operations, Theme & Storage
-- Safe & idempotent — run this once in your Supabase SQL Editor.
-- ============================================================================

-- 1. Upgrade queue_entries columns for wait analytics, email capture, and re-call alerts
alter table public.queue_entries
  add column if not exists registered_time text not null
    default to_char(now() at time zone 'Asia/Kuala_Lumpur', 'HH12:MI:SS AM'),
  add column if not exists email text,
  add column if not exists called_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists recall_count integer not null default 0,
  add column if not exists last_recalled_at timestamptz;

-- Backfill registered_time for any existing rows
update public.queue_entries
   set registered_time = to_char(created_at at time zone 'Asia/Kuala_Lumpur', 'HH12:MI:SS AM')
 where registered_time is null or registered_time = '';

-- 2. Allow 'skipped' (No-Show) status and optional phone numbers on queue_entries
do $$
declare
  r record;
begin
  for r in
    select conname
      from pg_constraint
     where conrelid = 'public.queue_entries'::regclass
       and contype = 'c'
       and (
         pg_get_constraintdef(oid) ilike '%status%'
         or pg_get_constraintdef(oid) ilike '%phone_number%'
       )
  loop
    execute format('alter table public.queue_entries drop constraint if exists %I', r.conname);
  end loop;
end;
$$;

alter table public.queue_entries
  add constraint queue_entries_status_check
  check (status in ('waiting', 'serving', 'done', 'skipped', 'cancelled'));

-- 3. Create queue_settings table (branding, theme presets, rules & capacity)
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

-- RLS for queue_settings
alter table public.queue_settings enable row level security;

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

-- Enable Realtime on queue_settings
alter table public.queue_settings replica identity full;

do $$
begin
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

-- 4. Update atomic RPCs (drop old 3-arg overload first to avoid ambiguity)
drop function if exists public.join_queue_today(text, text, date);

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

  -- Complete any currently serving guest(s) for today and stamp completed_at
  update public.queue_entries
     set status = 'done',
         completed_at = coalesce(completed_at, now())
   where queue_date = p_queue_date
     and status = 'serving';

  -- Promote the next waiting guest in line and stamp called_at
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

-- 5. Create public Storage bucket 'event-assets' for uploaded logos / corner art / backgrounds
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
