"use client";

import React, { useEffect, useRef } from "react";

interface ParticleSlot {
  positionClass: string;
  sizeClass: string;
  opacityClass: string;
  delay?: string;
}

const PARTICLE_SLOTS: ParticleSlot[] = [
  {
    positionClass: "top-[24%] left-[7%]",
    sizeClass: "h-10 w-10 sm:h-12 sm:w-12",
    opacityClass: "opacity-75",
  },
  {
    positionClass: "top-[34%] right-[7%]",
    sizeClass: "h-9 w-9 sm:h-11 sm:w-11",
    opacityClass: "opacity-70",
    delay: "1.4s",
  },
  {
    positionClass: "right-[9%] bottom-[27%]",
    sizeClass: "h-10 w-10 sm:h-12 sm:w-12",
    opacityClass: "opacity-75",
    delay: "2.6s",
  },
  {
    positionClass: "bottom-[31%] left-[9%]",
    sizeClass: "h-8 w-8 sm:h-10 sm:w-10",
    opacityClass: "opacity-65",
    delay: "0.8s",
  },
];

function getAssetExtension(url: string): string {
  try {
    const pathname = new URL(url, "https://placeholder.local").pathname;
    const ext = pathname.split(".").pop()?.toLowerCase() ?? "";
    return ext;
  } catch {
    const clean = url.split(/[?#]/)[0] ?? "";
    return clean.split(".").pop()?.toLowerCase() ?? "";
  }
}

function FloatingLottieParticle({
  url,
  className,
  style,
}: {
  url: string;
  className: string;
  style?: React.CSSProperties;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let animationInstance: { destroy: () => void } | null = null;

    import("lottie-web")
      .then((lottie) => {
        if (cancelled || !containerRef.current) return;
        const player = lottie.default ?? lottie;
        animationInstance = player.loadAnimation({
          container: containerRef.current,
          renderer: "svg",
          loop: true,
          autoplay: true,
          path: url,
        });
      })
      .catch(() => {
        // Ignore transient Lottie load failures so UI stays resilient
      });

    return () => {
      cancelled = true;
      animationInstance?.destroy();
    };
  }, [url]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
      style={style}
    />
  );
}

export function FloatingAnimationLayer({
  enabled,
  floatingAnimationUrl,
  accentSecondaryColor,
}: {
  enabled: boolean;
  floatingAnimationUrl?: string | null;
  accentSecondaryColor: string;
}) {
  if (!enabled) {
    return null;
  }

  const customUrl = floatingAnimationUrl?.trim() || null;

  if (!customUrl) {
    return (
      <>
        <span
          className="animate-gentle-float absolute top-[24%] left-[7%] text-sm opacity-55"
          style={{ color: accentSecondaryColor }}
        >
          ♥
        </span>
        <span
          className="animate-gentle-float absolute top-[34%] right-[7%] text-xs opacity-50"
          style={{
            color: accentSecondaryColor,
            animationDelay: "1.4s",
          }}
        >
          ♥
        </span>
        <span
          className="animate-gentle-float absolute right-[9%] bottom-[27%] text-sm opacity-55"
          style={{
            color: accentSecondaryColor,
            animationDelay: "2.6s",
          }}
        >
          ♥
        </span>
        <span
          className="animate-gentle-float absolute bottom-[31%] left-[9%] text-[11px] opacity-45"
          style={{
            color: accentSecondaryColor,
            animationDelay: "0.8s",
          }}
        >
          ♥
        </span>
      </>
    );
  }

  const ext = getAssetExtension(customUrl);
  const isVideo = ext === "mp4" || ext === "webm";
  const isLottie = ext === "json";

  return (
    <>
      {PARTICLE_SLOTS.map((slot, index) => {
        const animStyle = slot.delay ? { animationDelay: slot.delay } : undefined;
        const baseClasses = `animate-gentle-float pointer-events-none absolute ${slot.positionClass} ${slot.sizeClass} ${slot.opacityClass}`;

        if (isVideo) {
          return (
            <video
              key={`${customUrl}-${index}`}
              src={customUrl}
              autoPlay
              loop
              muted
              playsInline
              aria-hidden="true"
              className={`${baseClasses} object-contain`}
              style={animStyle}
            />
          );
        }

        if (isLottie) {
          return (
            <FloatingLottieParticle
              key={`${customUrl}-${index}`}
              url={customUrl}
              className={baseClasses}
              style={animStyle}
            />
          );
        }

        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${customUrl}-${index}`}
            src={customUrl}
            alt=""
            aria-hidden="true"
            className={`${baseClasses} object-contain`}
            style={animStyle}
          />
        );
      })}
    </>
  );
}
