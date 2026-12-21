-- ============================================================================
-- Migration v8: Enforce Per-Queue Unique Ticket Numbering
-- Safe & idempotent — works whether queue_id is text or uuid.
-- Replaces global (queue_date, queue_number) uniqueness with
-- (queue_id, queue_date, queue_number) so every event starts at #1.
-- ============================================================================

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
