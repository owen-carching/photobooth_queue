-- ============================================================================
-- Migration v6: Multi-Day Event Range & Daily vs Continuous Ticket Numbering
-- Safe & idempotent — run this once in your Supabase SQL Editor.
-- ============================================================================

-- 1. Add reset_mode, event_start_date, and event_end_date to queue_settings
alter table public.queue_settings
  add column if not exists reset_mode text not null default 'daily'
    check (reset_mode in ('daily', 'continuous')),
  add column if not exists event_start_date date,
  add column if not exists event_end_date date;

-- 2. Update join_queue_today RPC to support reset_mode ('daily' vs 'continuous')
drop function if exists public.join_queue_today(text, text, date, text, uuid, integer, text);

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
  v_reset_mode text;
  v_start_date date;
  v_end_date date;
  v_next_number integer;
  v_inserted public.queue_entries;
begin
  if p_queue_id is not null then
    select id, reset_mode, event_start_date, event_end_date
      into v_queue_id, v_reset_mode, v_start_date, v_end_date
      from public.queue_settings
     where id = p_queue_id
     limit 1;
  else
    select id, reset_mode, event_start_date, event_end_date
      into v_queue_id, v_reset_mode, v_start_date, v_end_date
      from public.queue_settings
     where is_default = true
     limit 1;
  end if;

  if v_queue_id is null then
    raise exception 'Target queue row not found in queue_settings';
  end if;

  v_reset_mode := coalesce(v_reset_mode, 'daily');

  perform pg_advisory_xact_lock(
    hashtext(
      'queue_entries_' || v_queue_id::text || '_' ||
      case when v_reset_mode = 'continuous' then 'continuous' else p_queue_date::text end
    )
  );

  if v_reset_mode = 'continuous' then
    select coalesce(max(queue_number), 0) + 1
      into v_next_number
      from public.queue_entries
     where queue_id = v_queue_id
       and (v_start_date is null or queue_date >= v_start_date)
       and (v_end_date is null or queue_date <= v_end_date);
  else
    select coalesce(max(queue_number), 0) + 1
      into v_next_number
      from public.queue_entries
     where queue_id = v_queue_id
       and queue_date = p_queue_date;
  end if;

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
