-- ============================================================================
-- Migration v4: Multi-Queue Support & 1-to-1 Friday Campaign Link
-- Safe & idempotent — run this once in your Supabase SQL Editor.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Convert queue_settings.id from TEXT ('default') to UUID if needed
do $$
declare
  v_id_type text;
begin
  select data_type
    into v_id_type
    from information_schema.columns
   where table_schema = 'public'
     and table_name = 'queue_settings'
     and column_name = 'id';

  if v_id_type is not null and v_id_type <> 'uuid' then
    -- Drop FK if re-running partially
    alter table public.queue_entries
      drop constraint if exists queue_entries_queue_id_fkey;

    alter table public.queue_settings
      drop constraint if exists queue_settings_pkey;

    alter table public.queue_settings
      alter column id drop default;

    alter table public.queue_settings
      alter column id type uuid
      using (
        case
          when id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
            then id::uuid
          else '00000000-0000-4000-8000-000000000001'::uuid
        end
      );

    alter table public.queue_settings
      alter column id set default gen_random_uuid();

    alter table public.queue_settings
      add constraint queue_settings_pkey primary key (id);
  end if;
end;
$$;

-- 2. Add multi-queue metadata columns to queue_settings
alter table public.queue_settings
  add column if not exists slug text,
  add column if not exists name text,
  add column if not exists campaign_id text,
  add column if not exists is_default boolean not null default false;

-- Backfill existing rows cleanly before setting NOT NULL / UNIQUE
update public.queue_settings
   set slug = coalesce(nullif(trim(slug), ''), case when id = '00000000-0000-4000-8000-000000000001'::uuid then 'default' else 'queue-' || left(id::text, 8) end),
       name = coalesce(nullif(trim(name), ''), coalesce(nullif(trim(event_title), ''), 'Default Queue'));

-- Ensure at least one row is marked is_default = true
do $$
begin
  if not exists (select 1 from public.queue_settings where is_default = true) then
    if exists (select 1 from public.queue_settings where slug = 'default') then
      update public.queue_settings set is_default = true where slug = 'default';
    else
      update public.queue_settings
         set is_default = true
       where id = (select id from public.queue_settings order by updated_at asc limit 1);
    end if;
  end if;
end;
$$;

-- Insert a default queue row if queue_settings was completely empty
insert into public.queue_settings (id, slug, name, is_default)
select '00000000-0000-4000-8000-000000000001'::uuid, 'default', 'Default Queue', true
where not exists (select 1 from public.queue_settings);

alter table public.queue_settings
  alter column slug set not null,
  alter column name set not null;

-- Unique constraints on slug, campaign_id, and single default row
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.queue_settings'::regclass
       and conname = 'queue_settings_slug_key'
  ) then
    alter table public.queue_settings add constraint queue_settings_slug_key unique (slug);
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.queue_settings'::regclass
       and conname = 'queue_settings_campaign_id_key'
  ) then
    alter table public.queue_settings add constraint queue_settings_campaign_id_key unique (campaign_id);
  end if;
end;
$$;

create unique index if not exists idx_queue_settings_single_default
  on public.queue_settings (is_default)
  where is_default = true;

-- Allow deleting non-default queues via anon/authenticated if needed by admin API
drop policy if exists "Allow anon delete queue settings" on public.queue_settings;
create policy "Allow anon delete queue settings"
  on public.queue_settings
  for delete
  to anon, authenticated
  using (is_default = false);

-- 3. Add queue_id to queue_entries, backfill to default queue, and scope numbering
alter table public.queue_entries
  add column if not exists queue_id uuid;

do $$
declare
  v_default_queue_id uuid;
begin
  select id
    into v_default_queue_id
    from public.queue_settings
   where is_default = true
   limit 1;

  if v_default_queue_id is null then
    select id
      into v_default_queue_id
      from public.queue_settings
     order by updated_at asc
     limit 1;
  end if;

  update public.queue_entries
     set queue_id = v_default_queue_id
   where queue_id is null;
end;
$$;

alter table public.queue_entries
  alter column queue_id set not null;

alter table public.queue_entries
  drop constraint if exists queue_entries_queue_id_fkey;

alter table public.queue_entries
  add constraint queue_entries_queue_id_fkey
  foreign key (queue_id)
  references public.queue_settings(id)
  on delete cascade;

-- Replace old (queue_date, queue_number) unique constraint with (queue_id, queue_date, queue_number)
alter table public.queue_entries
  drop constraint if exists queue_entries_date_number_unique;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.queue_entries'::regclass
       and conname = 'queue_entries_queue_date_number_unique'
  ) then
    alter table public.queue_entries
      add constraint queue_entries_queue_date_number_unique
      unique (queue_id, queue_date, queue_number);
  end if;
end;
$$;

create index if not exists idx_queue_entries_queue_date_status
  on public.queue_entries (queue_id, queue_date, status, queue_number);

create index if not exists idx_queue_entries_queue_date_number_desc
  on public.queue_entries (queue_id, queue_date, queue_number desc);

-- 4. Update atomic RPCs to scope by (p_queue_id, p_queue_date), defaulting to is_default = true
drop function if exists public.join_queue_today(text, text, date, text);
drop function if exists public.join_queue_today(text, text, date);

create or replace function public.join_queue_today(
  p_full_name text,
  p_phone_number text,
  p_queue_date date default current_date,
  p_email text default null,
  p_queue_id uuid default null
)
returns public.queue_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_queue_id uuid;
  v_next_number integer;
  v_inserted public.queue_entries;
begin
  if p_queue_id is not null then
    v_queue_id := p_queue_id;
  else
    select id
      into v_queue_id
      from public.queue_settings
     where is_default = true
     limit 1;
  end if;

  if v_queue_id is null then
    raise exception 'Default queue row not found in queue_settings';
  end if;

  perform pg_advisory_xact_lock(
    hashtext('queue_entries_' || v_queue_id::text || '_' || p_queue_date::text)
  );

  select coalesce(max(queue_number), 0) + 1
    into v_next_number
    from public.queue_entries
   where queue_id = v_queue_id
     and queue_date = p_queue_date;

  insert into public.queue_entries (
    queue_id,
    queue_number,
    queue_date,
    full_name,
    phone_number,
    email,
    status
  )
  values (
    v_queue_id,
    v_next_number,
    p_queue_date,
    trim(p_full_name),
    coalesce(nullif(trim(p_phone_number), ''), 'Not provided'),
    nullif(trim(coalesce(p_email, '')), ''),
    'waiting'
  )
  returning * into v_inserted;

  return v_inserted;
end;
$$;

drop function if exists public.call_next_queue_entry(date);

create or replace function public.call_next_queue_entry(
  p_queue_date date default current_date,
  p_queue_id uuid default null
)
returns public.queue_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_queue_id uuid;
  v_next public.queue_entries;
begin
  if p_queue_id is not null then
    v_queue_id := p_queue_id;
  else
    select id
      into v_queue_id
      from public.queue_settings
     where is_default = true
     limit 1;
  end if;

  if v_queue_id is null then
    raise exception 'Default queue row not found in queue_settings';
  end if;

  perform pg_advisory_xact_lock(
    hashtext('queue_entries_' || v_queue_id::text || '_' || p_queue_date::text)
  );

  update public.queue_entries
     set status = 'done',
         completed_at = coalesce(completed_at, now())
   where queue_id = v_queue_id
     and queue_date = p_queue_date
     and status = 'serving';

  update public.queue_entries
     set status = 'serving',
         called_at = coalesce(called_at, now())
   where id = (
     select id
       from public.queue_entries
      where queue_id = v_queue_id
        and queue_date = p_queue_date
        and status = 'waiting'
      order by queue_number asc
      limit 1
      for update skip locked
   )
  returning * into v_next;

  return v_next;
end;
$$;
