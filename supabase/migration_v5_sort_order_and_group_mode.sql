-- ============================================================================
-- Migration v5: Queue Ordering (sort_order) & Individual / Group Mode
-- Safe & idempotent — run this once in your Supabase SQL Editor.
-- ============================================================================

-- 1. Add sort_order, party_size, and group_relation to queue_entries
alter table public.queue_entries
  add column if not exists sort_order integer,
  add column if not exists party_size integer not null default 1 check (party_size >= 1 and party_size <= 20),
  add column if not exists group_relation text;

update public.queue_entries
   set sort_order = queue_number
 where sort_order is null;

create index if not exists idx_queue_entries_queue_date_sort
  on public.queue_entries (queue_id, queue_date, status, sort_order, created_at);

-- 2. Add queue_mode to queue_settings
alter table public.queue_settings
  add column if not exists queue_mode text not null default 'both'
    check (queue_mode in ('individual', 'group', 'both'));

-- 3. Update join_queue_today RPC to set sort_order = queue_number and store party_size/group_relation
drop function if exists public.join_queue_today(text, text, date, text, uuid);

create or replace function public.join_queue_today(
  p_full_name text,
  p_phone_number text,
  p_queue_date date default current_date,
  p_email text default null,
  p_queue_id uuid default null,
  p_party_size integer default 1,
  p_group_relation text default null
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
    sort_order,
    queue_date,
    full_name,
    phone_number,
    email,
    party_size,
    group_relation,
    status
  )
  values (
    v_queue_id,
    v_next_number,
    v_next_number,
    p_queue_date,
    trim(p_full_name),
    coalesce(nullif(trim(p_phone_number), ''), 'Not provided'),
    nullif(trim(coalesce(p_email, '')), ''),
    greatest(1, least(20, coalesce(p_party_size, 1))),
    nullif(trim(coalesce(p_group_relation, '')), ''),
    'waiting'
  )
  returning * into v_inserted;

  return v_inserted;
end;
$$;

-- 4. Update call_next_queue_entry RPC to order by coalesce(sort_order, queue_number) asc, created_at asc
drop function if exists public.call_next_queue_entry(date, uuid);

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
      order by coalesce(sort_order, queue_number) asc, created_at asc
      limit 1
      for update skip locked
   )
  returning * into v_next;

  return v_next;
end;
$$;
