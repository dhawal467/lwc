"use client";

import React from "react";

interface AtelierBackdropProps {
  subtle?: boolean;
  positioned?: "fixed" | "absolute";
}

/**
 * Unified, full-viewport architectural backdrop for Laxmi Wood Craft.
 * Combines diffused bespoke walnut-and-brass joinery photography,
 * seamless SVG timber growth-ring contours, one overhead skylight atmosphere,
 * and fine mineral grain — zero repeating tiles or disconnected gradient boxes.
 */
export function AtelierBackdrop({
  subtle = false,
  positioned = "fixed",
}: AtelierBackdropProps) {
  return (
    <div
      aria-hidden="true"
      className={`${positioned} inset-0 z-0 pointer-events-none select-none overflow-hidden bg-background`}
    >
      {/* Layer 1: Bespoke dark walnut & brass joinery photograph, seamlessly diffused */}
      <div
        className={
          subtle
            ? "absolute inset-0 opacity-[0.07] dark:opacity-[0.16]"
            : "absolute inset-0 opacity-[0.10] dark:opacity-[0.34]"
        }
      >
        <img
          src="/images/workshop-atelier.jpg"
          alt=""
          className="w-full h-full object-cover object-center scale-[1.03] saturate-[0.9] dark:saturate-[0.95] contrast-[1.04]"
        />
      </div>

      {/* Layer 2: Unified atelier lighting wash (single directional studio atmosphere, zero corner patches) */}
      <div
        className="
          absolute inset-0
          bg-[radial-gradient(ellipse_95%_70%_at_58%_28%,rgba(246,243,236,0.72)_0%,rgba(246,243,236,0.92)_58%,rgba(246,243,236,0.98)_100%)]
          dark:bg-[radial-gradient(ellipse_95%_70%_at_58%_26%,rgba(16,14,12,0.42)_0%,rgba(11,10,9,0.78)_60%,rgba(9,8,7,0.96)_100%)]
        "
      />

      {/* Layer 3: Subtle warm overhead skylight bloom */}
      <div
        className="
          absolute inset-0
          bg-[radial-gradient(ellipse_75%_45%_at_50%_-5%,rgba(180,83,9,0.08)_0%,transparent_72%)]
          dark:bg-[radial-gradient(ellipse_75%_45%_at_50%_-5%,rgba(218,140,56,0.13)_0%,transparent_72%)]
        "
      />

      {/* Layer 4: Continuous seamless wood-ring architectural contour lines (no tiled boxes) */}
      <svg
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        className="
          absolute inset-0 w-full h-full
          text-[#6E4924] opacity-[0.07]
          dark:text-[#E5A95C] dark:opacity-[0.075]
        "
        fill="none"
      >
        <defs>
          <radialGradient id="contourFade" cx="55%" cy="42%" r="62%">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="65%" stopColor="white" stopOpacity="0.55" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id="contourMask">
            <rect width="1600" height="1000" fill="url(#contourFade)" />
          </mask>
        </defs>

        <g mask="url(#contourMask)" stroke="currentColor" strokeWidth="1">
          <path d="M-120,760 C220,620 480,380 860,360 C1220,340 1440,180 1740,80" />
          <path d="M-100,820 C250,670 510,435 890,415 C1245,395 1470,240 1760,145" />
          <path d="M-80,885 C280,725 545,495 920,475 C1270,455 1500,305 1780,215" />
          <path d="M-60,955 C310,785 580,560 955,540 C1300,520 1530,375 1800,290" />
          <path d="M240,-60 C460,180 760,250 1120,210 C1380,180 1540,70 1700,-40" />
          <path d="M120,-60 C380,210 720,295 1105,265 C1390,240 1570,130 1740,20" />
          <path d="M0,-40 C300,250 670,350 1090,320 C1400,298 1600,190 1780,85" />
          <path d="M80,1040 C420,860 680,660 1030,635 C1350,610 1560,490 1780,410" />
        </g>
      </svg>

      {/* Layer 5: Seamless full-bleed matte surface micro-grain */}
      <svg className="absolute inset-0 w-full h-full opacity-[0.028] dark:opacity-[0.04] mix-blend-overlay">
        <filter id="atelierGrain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.8"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#atelierGrain)" />
      </svg>
    </div>
  );
}
