import React from 'react';

/**
 * CycloneIcon — Classic tropical cyclone hurricane swirl icon & system markers.
 *
 * Marker taxonomy:
 *   • Cyclone: rotating spiral filled #F5841F with glow drop-shadow(0 0 6px rgba(245,132,31,0.8))
 *   • Disturbance / Depression: 14px solid purple (#8B5CF6) circle with 2px white border & shadow
 *   • Other tracked systems: 14px solid blue (#0EA5E9) circle with 2px white border & shadow
 */

export const CYCLONE_FILL = '#F5841F';
export const CYCLONE_GLOW = 'drop-shadow(0 0 6px rgba(245,132,31,0.8))';
export const DISTURBANCE_COLOR = '#8B5CF6';
export const OTHER_SYSTEM_COLOR = '#0EA5E9';

const RISK_COLORS = {
  HIGH: {
    primary: CYCLONE_FILL,
    dark: '#C25E0A',
    glow: 'rgba(245, 132, 31, 0.8)',
    spinDuration: '2s',
    label: 'Danger',
  },
  MEDIUM: {
    primary: CYCLONE_FILL,
    dark: '#C25E0A',
    glow: 'rgba(245, 132, 31, 0.8)',
    spinDuration: '3.5s',
    label: 'Warning',
  },
  LOW: {
    primary: DISTURBANCE_COLOR,
    dark: '#5B21B6',
    glow: 'rgba(139, 92, 246, 0.5)',
    spinDuration: '6s',
    label: 'Low',
  },
};

export function getStormMarkerKind(storm) {
  const rawStatus = (storm?.status || '').toUpperCase();
  const rawName = (storm?.name || '').toUpperCase();
  const categoryLevel = (storm?.categoryLevel || '').toUpperCase();

  if (
    rawStatus.includes('DISTURBANCE') ||
    rawStatus.includes('DEPRESSION') ||
    rawStatus.includes('INVEST') ||
    rawName.includes('INVEST')
  ) {
    return 'disturbance';
  }

  if (
    rawStatus.includes('HURRICANE') ||
    rawStatus.includes('TYPHOON') ||
    rawStatus.includes('CYCLONE') ||
    rawStatus.includes('CYCLONIC') ||
    categoryLevel === 'HIGH'
  ) {
    return 'cyclone';
  }

  return 'other';
}

export default function CycloneIcon({ riskLevel = 'HIGH', size = 36, className = '' }) {
  const risk = RISK_COLORS[riskLevel] || RISK_COLORS.HIGH;

  return (
    <div
      className={`cyclone-icon-wrapper ${className}`}
      style={{
        width: size,
        height: size,
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        style={{
          animation: `cyclone-spin ${risk.spinDuration} linear infinite`,
          filter: CYCLONE_GLOW,
        }}
      >
        {/* Spiral arm 1 — top-right swooping clockwise outward */}
        <path
          d="M50,18 C68,18 82,32 82,50 C82,58 79,65 74,70
             C70,74 64,72 62,68 C58,62 68,58 70,50
             C70,38 62,30 50,30 C48,30 46,28 46,26 C46,22 48,18 50,18 Z"
          fill={CYCLONE_FILL}
        />

        {/* Spiral arm 2 — bottom-left swooping clockwise outward */}
        <path
          d="M50,82 C32,82 18,68 18,50 C18,42 21,35 26,30
             C30,26 36,28 38,32 C42,38 32,42 30,50
             C30,62 38,70 50,70 C52,70 54,72 54,74 C54,78 52,82 50,82 Z"
          fill={CYCLONE_FILL}
        />

        {/* White eye center */}
        <circle cx="50" cy="50" r="7" fill="white" />
      </svg>
    </div>
  );
}

/**
 * Generate Leaflet divIcon HTML string for a storm marker.
 *
 * @param {Object} storm — Storm object with status / categoryLevel
 * @param {number} markerSize — Cyclone swirl size in px (default 36)
 * @returns {string} HTML string
 */
export function createCycloneMarkerIcon(storm, markerSize = 36) {
  const kind = getStormMarkerKind(storm);

  if (kind !== 'cyclone') {
    const dotColor = kind === 'disturbance' ? DISTURBANCE_COLOR : OTHER_SYSTEM_COLOR;
    return `
      <div style="
        width: 14px;
        height: 14px;
        border-radius: 9999px;
        background-color: ${dotColor};
        border: 2px solid #FFFFFF;
        box-sizing: border-box;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.65);
        cursor: pointer;
      "></div>
    `;
  }

  const level = storm?.categoryLevel || 'HIGH';
  const risk = RISK_COLORS[level] || RISK_COLORS.HIGH;

  return `
    <div style="
      position: relative;
      width: ${markerSize}px;
      height: ${markerSize}px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    ">
      <svg
        width="${markerSize}"
        height="${markerSize}"
        viewBox="0 0 100 100"
        style="
          animation: cyclone-spin ${risk.spinDuration} linear infinite;
          filter: ${CYCLONE_GLOW};
        "
      >
        <!-- Spiral arm 1: top-right swooping outward -->
        <path
          d="M50,18 C68,18 82,32 82,50 C82,58 79,65 74,70
             C70,74 64,72 62,68 C58,62 68,58 70,50
             C70,38 62,30 50,30 C48,30 46,28 46,26 C46,22 48,18 50,18 Z"
          fill="${CYCLONE_FILL}"
        />

        <!-- Spiral arm 2: bottom-left swooping outward -->
        <path
          d="M50,82 C32,82 18,68 18,50 C18,42 21,35 26,30
             C30,26 36,28 38,32 C42,38 32,42 30,50
             C30,62 38,70 50,70 C52,70 54,72 54,74 C54,78 52,82 50,82 Z"
          fill="${CYCLONE_FILL}"
        />

        <!-- White eye -->
        <circle cx="50" cy="50" r="7" fill="white" />
      </svg>
    </div>
  `;
}

export { RISK_COLORS };
