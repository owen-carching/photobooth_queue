import React from "react";
import {
  DEFAULT_QUEUE_SETTINGS,
  getThemeCssVars,
} from "@/lib/theme-presets";
import type { QueueSettings } from "@/types/queue";

interface RomanticFrameProps {
  children: React.ReactNode;
  variant?: "ipad" | "mobile";
  settings?: QueueSettings | null;
  className?: string;
}

/**
 * Layered rose bouquet SVG crafted for the four corners — dynamically tinted
 * using the configured theme's accent colors while keeping center content clean.
 */
function CornerRoseCluster({
  className,
  accentColor = "#9E1B32",
  secondaryColor = "#C92A42",
}: {
  className?: string;
  accentColor?: string;
  secondaryColor?: string;
}) {
  return (
    <svg
      viewBox="0 0 220 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Botanical leaves tucked behind blooms */}
      <path
        d="M84 18C116 14 142 26 156 42C132 50 106 46 84 18Z"
        fill="#2B4C2A"
      />
      <path
        d="M92 22C118 28 136 34 150 40"
        stroke="#466D44"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M18 88C14 120 26 146 42 162C52 136 46 110 18 88Z"
        fill="#244023"
      />
      <path
        d="M22 96C29 120 35 138 40 154"
        stroke="#466D44"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M88 86C114 94 132 110 140 132C114 132 94 116 88 86Z"
        fill="#315630"
      />
      <path
        d="M48 118C52 146 66 168 86 180C88 154 74 132 48 118Z"
        fill="#294828"
      />
      <path
        d="M120 46C146 50 168 64 180 84C154 86 132 72 120 46Z"
        fill="#244023"
      />

      {/* Secondary upper-right rose */}
      <g transform="translate(88, 6)">
        <circle cx="34" cy="34" r="28" fill="#5D0D1C" />
        <path
          d="M34 8C50 8 60 20 58 35C56 50 42 60 28 57C14 54 7 40 11 25C15 12 24 8 34 8Z"
          fill={accentColor}
        />
        <path
          d="M34 14C46 14 53 24 50 35C47 45 36 51 26 48C17 45 14 34 18 24C21 17 27 14 34 14Z"
          fill={secondaryColor}
        />
        <path
          d="M33 21C41 21 45 27 43 34C41 40 34 43 28 40C23 37 22 30 26 25C28 22 30 21 33 21Z"
          fill={accentColor}
          opacity="0.88"
        />
        <path
          d="M28 29C31 25 38 26 39 31C40 36 34 39 30 36C27 34 28 30 32 30"
          stroke="#F9C6D3"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.7"
        />
      </g>

      {/* Secondary lower-left rose */}
      <g transform="translate(6, 88)">
        <circle cx="34" cy="34" r="27" fill="#5D0D1C" />
        <path
          d="M34 9C49 9 59 21 57 36C55 49 42 58 28 56C15 54 8 40 12 26C16 13 24 9 34 9Z"
          fill={accentColor}
        />
        <path
          d="M34 15C45 15 52 24 49 35C46 44 36 50 27 47C18 44 15 34 19 25C22 18 28 15 34 15Z"
          fill={secondaryColor}
        />
        <path
          d="M33 22C40 22 44 28 42 34C40 40 34 42 28 39C24 36 23 30 27 25C29 23 31 22 33 22Z"
          fill={accentColor}
          opacity="0.85"
        />
        <path
          d="M29 30C32 26 38 27 39 32C40 36 34 39 30 36"
          stroke="#F9C6D3"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.7"
        />
      </g>

      {/* Primary corner hero rose */}
      <g transform="translate(-6, -6)">
        <circle cx="58" cy="58" r="50" fill="#4D0A16" />
        <path
          d="M58 10C85 10 106 30 104 58C102 84 80 105 53 103C27 101 9 79 13 52C17 26 35 10 58 10Z"
          fill={accentColor}
        />
        <path
          d="M58 17C80 15 98 33 95 56C92 78 73 95 50 92C29 89 17 70 21 48C25 28 40 18 58 17Z"
          fill={secondaryColor}
          opacity="0.92"
        />
        <path
          d="M57 25C75 24 88 38 85 55C82 72 67 84 49 81C33 78 24 63 28 47C32 32 43 26 57 25Z"
          fill={secondaryColor}
        />
        <path
          d="M58 33C70 33 79 43 76 55C73 67 62 74 50 72C39 70 33 59 36 48C39 38 47 33 58 33Z"
          fill={accentColor}
        />
        <path
          d="M57 41C65 41 71 47 69 55C67 62 59 67 52 65C45 63 41 56 44 49C46 43 51 41 57 41Z"
          fill={secondaryColor}
        />
        <path
          d="M49 52C52 46 61 46 63 53C65 60 56 65 50 61C45 58 46 50 53 48C57 47 60 50 58 54"
          stroke="#FAD2DE"
          strokeWidth="1.7"
          strokeLinecap="round"
          opacity="0.78"
        />
      </g>

      {/* Accent rosebuds & fallen petals */}
      <circle cx="114" cy="96" r="8" fill={accentColor} />
      <circle cx="112" cy="94" r="5" fill={secondaryColor} />
      <circle cx="94" cy="122" r="6" fill={accentColor} />
      <circle cx="142" cy="78" r="4.5" fill={secondaryColor} />
      <circle cx="76" cy="148" r="4.5" fill={secondaryColor} />
      <circle cx="164" cy="52" r="3.5" fill={accentColor} opacity="0.85" />
      <circle cx="52" cy="168" r="3.5" fill={accentColor} opacity="0.85" />
    </svg>
  );
}

/**
 * Dynamic themed frame supporting live background gradients, uploaded background
 * images, corner rose/custom graphics, and optional floating hearts.
 */
export function RomanticFrame({
  children,
  variant = "ipad",
  settings,
  className = "",
}: RomanticFrameProps) {
  const activeSettings = settings ?? DEFAULT_QUEUE_SETTINGS;
  const themeVars = getThemeCssVars(activeSettings);

  const cornerSize =
    variant === "ipad"
      ? "w-36 h-36 sm:w-44 sm:h-44 lg:w-52 lg:h-52 opacity-90"
      : "w-28 h-28 sm:w-36 sm:h-36 opacity-80";

  const backgroundStyle: React.CSSProperties = {
    ...themeVars,
    color: "var(--theme-text)",
    backgroundColor: activeSettings.bg_color_start,
    backgroundImage: activeSettings.background_image_url
      ? `linear-gradient(135deg, ${activeSettings.bg_color_start}cc, ${activeSettings.bg_color_end}dd), url(${activeSettings.background_image_url})`
      : `linear-gradient(135deg, ${activeSettings.bg_color_start} 0%, ${activeSettings.bg_color_end} 100%)`,
    backgroundSize: "cover",
    backgroundPosition: "center",
  };

  const showCustomCorners =
    activeSettings.corner_style === "custom" &&
    Boolean(activeSettings.corner_graphic_url);
  const showRoses =
    activeSettings.corner_style === "roses" ||
    (activeSettings.corner_style === "custom" &&
      !activeSettings.corner_graphic_url);

  return (
    <div
      style={backgroundStyle}
      className={`relative min-h-dvh w-full overflow-x-hidden transition-colors duration-500 ${className}`}
    >
      {/* Four Corner Accents (non-interactive, screen-edge anchored) */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
        aria-hidden="true"
      >
        {showRoses && (
          <>
            <CornerRoseCluster
              accentColor={activeSettings.accent_color}
              secondaryColor={activeSettings.accent_secondary_color}
              className={`absolute -top-3 -left-3 ${cornerSize} drop-shadow-[0_8px_16px_rgba(110,16,34,0.18)]`}
            />
            <CornerRoseCluster
              accentColor={activeSettings.accent_color}
              secondaryColor={activeSettings.accent_secondary_color}
              className={`absolute -top-3 -right-3 -scale-x-100 ${cornerSize} drop-shadow-[0_8px_16px_rgba(110,16,34,0.18)]`}
            />
            <CornerRoseCluster
              accentColor={activeSettings.accent_color}
              secondaryColor={activeSettings.accent_secondary_color}
              className={`absolute -bottom-3 -left-3 -scale-y-100 ${cornerSize} drop-shadow-[0_8px_16px_rgba(110,16,34,0.18)]`}
            />
            <CornerRoseCluster
              accentColor={activeSettings.accent_color}
              secondaryColor={activeSettings.accent_secondary_color}
              className={`absolute -right-3 -bottom-3 scale-[-1] ${cornerSize} drop-shadow-[0_8px_16px_rgba(110,16,34,0.18)]`}
            />
          </>
        )}

        {showCustomCorners && activeSettings.corner_graphic_url && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeSettings.corner_graphic_url}
              alt=""
              className={`absolute top-0 left-0 object-contain ${cornerSize}`}
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeSettings.corner_graphic_url}
              alt=""
              className={`absolute top-0 right-0 -scale-x-100 object-contain ${cornerSize}`}
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeSettings.corner_graphic_url}
              alt=""
              className={`absolute bottom-0 left-0 -scale-y-100 object-contain ${cornerSize}`}
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeSettings.corner_graphic_url}
              alt=""
              className={`absolute right-0 bottom-0 scale-[-1] object-contain ${cornerSize}`}
            />
          </>
        )}

        {/* Subtle scattered floating heart accents (when enabled) */}
        {activeSettings.show_floating_hearts && (
          <>
            <span
              className="animate-gentle-float absolute top-[24%] left-[7%] text-sm opacity-55"
              style={{ color: activeSettings.accent_secondary_color }}
            >
              ♥
            </span>
            <span
              className="animate-gentle-float absolute top-[34%] right-[7%] text-xs opacity-50"
              style={{
                color: activeSettings.accent_secondary_color,
                animationDelay: "1.4s",
              }}
            >
              ♥
            </span>
            <span
              className="animate-gentle-float absolute right-[9%] bottom-[27%] text-sm opacity-55"
              style={{
                color: activeSettings.accent_secondary_color,
                animationDelay: "2.6s",
              }}
            >
              ♥
            </span>
            <span
              className="animate-gentle-float absolute bottom-[31%] left-[9%] text-[11px] opacity-45"
              style={{
                color: activeSettings.accent_secondary_color,
                animationDelay: "0.8s",
              }}
            >
              ♥
            </span>
          </>
        )}
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 flex min-h-dvh w-full flex-col">
        {children}
      </div>
    </div>
  );
}

/**
 * Small tracked-out divider with optional heart or star glyphs.
 */
export function HeartCaption({
  children,
  showHearts = true,
  icon,
  className = "",
}: {
  children: React.ReactNode;
  showHearts?: boolean;
  icon?: string;
  className?: string;
}) {
  const trimmedIcon = icon?.trim() ?? "";
  const hideIcon = trimmedIcon.toLowerCase() === "none";
  const glyph = trimmedIcon && !hideIcon ? trimmedIcon : showHearts ? "♥" : "✦";
  return (
    <p
      className={`inline-flex items-center justify-center gap-2 text-[11px] font-semibold tracking-[0.22em] uppercase ${className}`}
      style={{ color: "var(--theme-accent)" }}
    >
      {!hideIcon && (
        <span aria-hidden="true" className="opacity-80">
          {glyph}
        </span>
      )}
      <span>{children}</span>
      {!hideIcon && (
        <span aria-hidden="true" className="opacity-80">
          {glyph}
        </span>
      )}
    </p>
  );
}
