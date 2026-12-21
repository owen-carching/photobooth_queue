import type React from "react";
import type { FontPresetId, QueueSettings, ThemePresetId } from "@/types/queue";

export const DEFAULT_QUEUE_SETTINGS: QueueSettings = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "default",
  name: "Default Queue",
  campaign_id: null,
  is_default: true,
  event_title: "Till Death Do Us Part",
  event_subtitle: "Strike a pose with your one true love...",
  join_subtitle: "Enter your details to claim your place...",
  join_eyebrow_text: "Photobooth Companion",
  join_eyebrow_icon: "",
  join_button_text: "Join Queue",
  join_button_icon: "heart",
  qr_cta_text: "Scan to Claim Your Spot",
  theme_preset: "romantic-gothic",
  bg_color_start: "#FDE8EE",
  bg_color_end: "#FAD2DE",
  card_bg_color: "#FFF8FA",
  accent_color: "#9E1B32",
  accent_secondary_color: "#C92A42",
  text_primary_color: "#1D0D13",
  qr_fg_color: "#1D0D13",
  qr_bg_color: "#FFFFFF",
  font_preset: "romantic",
  corner_style: "roses",
  show_floating_hearts: true,
  floating_animation_url: null,
  logo_url: null,
  corner_graphic_url: null,
  background_image_url: null,
  is_open: true,
  is_paused: false,
  pause_message: "Brief intermission — photobooth will resume shortly.",
  closed_message: "Queue sign-ups are currently closed for this session.",
  max_waiting_capacity: 50,
  est_minutes_per_session: 3,
  phone_requirement: "required",
  email_requirement: "hidden",
  queue_mode: "both",
  reset_mode: "daily",
  event_start_date: null,
  event_end_date: null,
  show_kiosk_staff_button: true,
};

export const THEME_PRESETS: Record<
  Exclude<ThemePresetId, "custom">,
  Partial<QueueSettings>
> = {
  "romantic-gothic": {
    theme_preset: "romantic-gothic",
    bg_color_start: "#FDE8EE",
    bg_color_end: "#FAD2DE",
    card_bg_color: "#FFF8FA",
    accent_color: "#9E1B32",
    accent_secondary_color: "#C92A42",
    text_primary_color: "#1D0D13",
    font_preset: "romantic",
    corner_style: "roses",
    show_floating_hearts: true,
  },
  "corporate-clean": {
    theme_preset: "corporate-clean",
    bg_color_start: "#F8FAFC",
    bg_color_end: "#E2E8F0",
    card_bg_color: "#FFFFFF",
    accent_color: "#0F172A",
    accent_secondary_color: "#2563EB",
    text_primary_color: "#0F172A",
    font_preset: "modern",
    corner_style: "none",
    show_floating_hearts: false,
  },
  "midnight-horror": {
    theme_preset: "midnight-horror",
    bg_color_start: "#14080E",
    bg_color_end: "#260B15",
    card_bg_color: "#1F0D16",
    accent_color: "#E11D48",
    accent_secondary_color: "#FB7185",
    text_primary_color: "#FFF1F2",
    font_preset: "gothic",
    corner_style: "roses",
    show_floating_hearts: false,
  },
  "golden-gala": {
    theme_preset: "golden-gala",
    bg_color_start: "#FDFBF7",
    bg_color_end: "#F5EFE0",
    card_bg_color: "#FFFFFF",
    accent_color: "#926F34",
    accent_secondary_color: "#B88E44",
    text_primary_color: "#1C1917",
    font_preset: "editorial",
    corner_style: "none",
    show_floating_hearts: false,
  },
};

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(158, 27, 50, ${alpha})`;
  }
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function isDarkHex(hex: string): boolean {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

export function getTitleFontClass(fontPreset: FontPresetId): string {
  switch (fontPreset) {
    case "modern":
      return "font-sans font-bold tracking-tight";
    case "editorial":
      return "font-serif font-semibold tracking-wide";
    case "gothic":
      return "font-serif font-bold uppercase tracking-[0.1em]";
    case "romantic":
    default:
      return "font-script";
  }
}

export function getThemeCssVars(settings: QueueSettings): React.CSSProperties {
  const darkSurface = isDarkHex(settings.card_bg_color);
  const mutedColor = darkSurface
    ? hexToRgba(settings.text_primary_color, 0.72)
    : hexToRgba(settings.text_primary_color, 0.68);
  const softTileBg = darkSurface
    ? hexToRgba(settings.accent_color, 0.14)
    : hexToRgba(settings.bg_color_start, 0.72);
  const inputBg = darkSurface ? "rgba(255, 255, 255, 0.06)" : "#FFFFFF";

  return {
    "--theme-bg-start": settings.bg_color_start,
    "--theme-bg-end": settings.bg_color_end,
    "--theme-card-bg": hexToRgba(settings.card_bg_color, 0.92),
    "--theme-card-solid": settings.card_bg_color,
    "--theme-accent": settings.accent_color,
    "--theme-accent-2": settings.accent_secondary_color,
    "--theme-accent-soft": hexToRgba(settings.accent_color, 0.14),
    "--theme-border": hexToRgba(settings.accent_color, darkSurface ? 0.3 : 0.18),
    "--theme-text": settings.text_primary_color,
    "--theme-muted": mutedColor,
    "--theme-soft-tile": softTileBg,
    "--theme-input-bg": inputBg,
  } as React.CSSProperties;
}
