-- ============================================================================
-- Migration v7: Backfill any orphaned queue_entries where queue_id IS NULL
-- Safe & idempotent — works whether queue_id is text or uuid.
-- ============================================================================

do $$
declare
  v_default_queue_id text;
  v_entry_queue_id_type text;
begin
  select id::text
    into v_default_queue_id
    from public.queue_settings
   where is_default = true
   limit 1;

  if v_default_queue_id is null then
    select id::text
      into v_default_queue_id
      from public.queue_settings
     where slug = 'default'
     order by updated_at asc
     limit 1;
  end if;

  if v_default_queue_id is null then
    select id::text
      into v_default_queue_id
      from public.queue_settings
     order by updated_at asc
     limit 1;
  end if;

  if v_default_queue_id is not null then
    select data_type
      into v_entry_queue_id_type
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'queue_entries'
       and column_name = 'queue_id';

    if v_entry_queue_id_type = 'uuid' then
      update public.queue_entries
         set queue_id = v_default_queue_id::uuid
       where queue_id is null;
    elsif v_entry_queue_id_type is not null then
      update public.queue_entries
         set queue_id = v_default_queue_id
       where queue_id is null;
    end if;
  end if;
end;
$$;
