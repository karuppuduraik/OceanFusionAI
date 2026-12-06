import React, { useMemo, useRef, useEffect } from 'react';
import { Marker, Tooltip, Polyline, CircleMarker } from 'react-leaflet';
import L from 'leaflet';
import { useLanguage } from '../../context/LanguageContext';
import {
  createCycloneMarkerIcon,
  getStormMarkerKind,
  CYCLONE_FILL,
  DISTURBANCE_COLOR,
  OTHER_SYSTEM_COLOR,
} from './CycloneIcon';

/**
 * Clean & simplify raw GDACS classification string into a neat, short label.
 * e.g. "HURRICANE/TYPHOON > 74 MPH (MAXIMUM WIND SPEED OF 250 KM/H)" → "Typhoon"
 */
function getCleanStatus(rawStatus, categoryLevel, language) {
  if (!rawStatus || rawStatus === 'Unknown') {
    if (categoryLevel === 'HIGH') return language === 'ta' ? 'அபாயம்' : 'Danger';
    if (categoryLevel === 'MEDIUM') return language === 'ta' ? 'எச்சரிக்கை' : 'Warning';
    return language === 'ta' ? 'குறைந்த வாய்ப்பு' : 'Low Chance';
  }

  const s = rawStatus.toUpperCase();

  if (s.includes('TYPHOON')) return 'Typhoon';
  if (s.includes('HURRICANE')) return 'Hurricane';
  if (s.includes('SEVERE CYCLONIC') || s.includes('SEVERE CYCLONE')) return 'Severe Cyclone';
  if (s.includes('CYCLONE') || s.includes('CYCLONIC')) return 'Cyclone';
  if (s.includes('TROPICAL STORM')) return 'Tropical Storm';
  if (s.includes('DEPRESSION')) return 'Depression';
  if (s.includes('DISTURBANCE') || s.includes('INVEST')) return 'Disturbance';

  if (rawStatus.length <= 16) return rawStatus;

  if (categoryLevel === 'HIGH') return 'High Risk Storm';
  if (categoryLevel === 'MEDIUM') return 'Tropical Storm';
  return 'Disturbance';
}

/**
 * Clean storm name (removes trailing year code like "-26" if attached by GDACS).
 */
function getCleanName(rawName) {
  if (!rawName) return 'Cyclone';
  return rawName.replace(/-\d{2}$/, '').trim();
}

/**
 * Create a rotating cyclone swirl or 14px colored circle marker depending on system type.
 */
export const createStormDotIcon = (storm) => {
  const kind = getStormMarkerKind(storm);
  const isCyclone = kind === 'cyclone';
  const markerSize = isCyclone ? 36 : 14;
  const html = createCycloneMarkerIcon(storm, 36);

  return L.divIcon({
    className: isCyclone ? 'zoom-earth-cyclone-icon' : 'zoom-earth-storm-dot-icon',
    html,
    iconSize: [markerSize, markerSize],
    iconAnchor: [markerSize / 2, markerSize / 2],
    popupAnchor: [0, -markerSize / 2],
    tooltipAnchor: [0, isCyclone ? -18 : -9],
  });
};

export default function ZoomEarthStormMarker({ storm, onSelect, isSelected = false }) {
  const { language } = useLanguage();
  const markerRef = useRef(null);

  const markerIcon = useMemo(
    () => (storm ? createStormDotIcon(storm) : null),
    [storm?.id, storm?.categoryLevel, storm?.status, storm?.windSpeed]
  );

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;
    if (isSelected) {
      marker.openTooltip();
    } else {
      marker.closeTooltip();
    }
  }, [isSelected]);

  if (!storm) return null;

  // Split track into past (before current position) and forecast (after) using nearest track point
  const trackPoints = storm.track || [];
  let currentIdx = -1;
  if (trackPoints.length > 0 && Array.isArray(storm.position)) {
    let bestDist = Infinity;
    trackPoints.forEach((pt, idx) => {
      const d = Math.hypot(pt[0] - storm.position[0], pt[1] - storm.position[1]);
      if (d < bestDist) {
        bestDist = d;
        currentIdx = idx;
      }
    });
    if (bestDist > 2.5) currentIdx = -1;
  }

  const pastTrack = currentIdx >= 0 ? trackPoints.slice(0, currentIdx + 1) : trackPoints;
  const forecastTrack = currentIdx >= 0 ? trackPoints.slice(currentIdx) : [];

  const kind = getStormMarkerKind(storm);
  const tooltipBg =
    kind === 'cyclone'
      ? CYCLONE_FILL
      : kind === 'disturbance'
      ? DISTURBANCE_COLOR
      : OTHER_SYSTEM_COLOR;

  const cleanName = getCleanName(storm.name);
  const cleanStatus = getCleanStatus(storm.status, storm.categoryLevel, language);

  return (
    <>
      {/* TRACK LINE — always visible for each cyclone */}
      {trackPoints.length > 0 && (
        <>
          {/* Dark outer casing for crisp visibility over bright clouds & ocean */}
          {trackPoints.length > 1 && (
            <Polyline
              positions={trackPoints}
              pathOptions={{
                color: 'rgba(15, 23, 42, 0.55)',
                weight: 5.5,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
          )}

          {/* Past trajectory — solid amber/orange line */}
          {pastTrack.length > 1 && (
            <Polyline
              positions={pastTrack}
              pathOptions={{
                color: '#F59E0B',
                weight: 3.2,
                opacity: 0.98,
                lineCap: 'round',
              }}
            />
          )}

          {/* Forecast trajectory — dashed emerald green line */}
          {forecastTrack.length > 1 && (
            <Polyline
              positions={forecastTrack}
              pathOptions={{
                color: '#10B981',
                weight: 3.2,
                opacity: 0.95,
                dashArray: '7 5',
                lineCap: 'round',
              }}
            />
          )}

          {/* If no split found, show entire track as solid orange line */}
          {currentIdx < 0 && trackPoints.length > 1 && (
            <Polyline
              positions={trackPoints}
              pathOptions={{
                color: '#F59E0B',
                weight: 3.2,
                opacity: 0.98,
                lineCap: 'round',
              }}
            />
          )}

          {/* Track point dots along the path */}
          {trackPoints.map((pt, i) => (
            <CircleMarker
              key={`tp-${storm.id}-${i}`}
              center={pt}
              radius={3}
              pathOptions={{
                color: '#FFFFFF',
                fillColor: i <= currentIdx || currentIdx < 0 ? '#F59E0B' : '#10B981',
                fillOpacity: 1,
                weight: 1.25,
              }}
            />
          ))}
        </>
      )}

      {/* Storm Marker — always visible */}
      <Marker
        ref={markerRef}
        position={storm.position}
        icon={markerIcon}
        eventHandlers={{
          click: () => onSelect?.(storm),
          mouseover: (e) => e.target.openTooltip(),
          mouseout: (e) => {
            if (!isSelected) {
              e.target.closeTooltip();
            }
          },
        }}
      >
        {/* Hover badge tooltip — Name, Wind Speed, Short Type with system color */}
        <Tooltip
          direction="top"
          offset={[0, kind === 'cyclone' ? -18 : -9]}
          opacity={1}
          className="zoom-earth-storm-tooltip"
        >
          <div className="flex flex-col items-center select-none pointer-events-none filter drop-shadow-lg">
            <div
              style={{
                backgroundColor: tooltipBg,
                boxShadow: `0 4px 16px -2px ${tooltipBg}66, 0 2px 8px -1px rgba(0,0,0,0.3)`,
              }}
              className="text-white px-2.5 py-1.5 rounded-xl text-center min-w-[80px] max-w-[130px] border border-white/20 backdrop-blur-md transition-all duration-300"
            >
              {/* Storm Name */}
              <div className="font-bold text-[11px] tracking-wide text-white uppercase leading-tight truncate">
                {cleanName}
              </div>

              {/* Wind Speed */}
              <div className="font-bold text-[13px] font-mono text-white leading-tight my-0.5 tracking-tight">
                {storm.windSpeed || '—'}
              </div>

              {/* Clean classification chip */}
              <div className="inline-block px-1.5 py-0.5 rounded-full bg-black/20 text-[9px] font-semibold text-white/90 uppercase tracking-wider truncate max-w-full">
                {cleanStatus}
              </div>
            </div>

            {/* Downward triangle pointer */}
            <div
              style={{
                width: 0,
                height: 0,
                borderLeft: '5px solid transparent',
                borderRight: '5px solid transparent',
                borderTop: `6px solid ${tooltipBg}`,
                filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.25))',
              }}
            />
          </div>
        </Tooltip>
      </Marker>
    </>
  );
}
