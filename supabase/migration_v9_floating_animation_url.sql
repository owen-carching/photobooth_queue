-- ============================================================================
-- Migration v9: Custom Floating Animation Asset URL on queue_settings
-- Safe & idempotent — run this once in your Supabase SQL Editor.
-- ============================================================================

alter table public.queue_settings
  add column if not exists floating_animation_url text;
