-- ============================================================================
-- Migration v3: Customizable Join Page Eyebrow, Button Text & Icons
-- Safe & idempotent — run this once in your Supabase SQL Editor.
-- ============================================================================

alter table public.queue_settings
  add column if not exists join_eyebrow_text text not null default 'Photobooth Companion',
  add column if not exists join_eyebrow_icon text not null default '',
  add column if not exists join_button_text text not null default 'Join Queue',
  add column if not exists join_button_icon text not null default 'heart',
  add column if not exists qr_fg_color text not null default '#1D0D13',
  add column if not exists qr_bg_color text not null default '#FFFFFF';
