import L from 'leaflet';

// Custom SVG HTML Buoy Icon with pulsating radar ring
export const createBuoyIcon = (status = 'Nominal') => {
  const isHighAlert = status.includes('Advisory') || status.includes('Alert') || status.includes('Watch');
  const color = isHighAlert ? '#F59E0B' : '#19A7CE';
  const pulseColor = isHighAlert ? 'rgba(245, 158, 11, 0.4)' : 'rgba(25, 167, 206, 0.4)';

  return L.divIcon({
    className: 'custom-buoy-marker',
    html: `
      <div style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
        <div style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background: ${pulseColor}; animation: beaconPulse 2s infinite ease-out;"></div>
        <div style="width: 22px; height: 22px; border-radius: 50%; background: #0B2447; border: 2.5px solid ${color}; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 10px ${color};">
          <div style="width: 8px; height: 8px; border-radius: 50%; background: ${color};"></div>
        </div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16]
  });
};

// Custom Ship Icon with heading rotation
export const createShipIcon = (course = 0, type = 'Research') => {
  const isResearch = type.includes('Research');
  const color = isResearch ? '#38E5FF' : '#AFD3E2';

  return L.divIcon({
    className: 'custom-ship-marker',
    html: `
      <div style="transform: rotate(${course}deg); width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="${color}" stroke="#0B2447" stroke-width="1.5" style="filter: drop-shadow(0 2px 4px rgba(0,0,0,0.5));">
          <path d="M12 2 L19 21 L12 17 L5 21 Z" />
        </svg>
      </div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14]
  });
};

// Cyclone Eye Icon with classic hurricane swirl — compact & rotating
export const createCycloneIcon = () => {
  const size = 36;
  return L.divIcon({
    className: 'custom-cyclone-marker',
    html: `
      <div style="position: relative; width: ${size}px; height: ${size}px; display: flex; align-items: center; justify-content: center;">
        <div style="position: absolute; width: ${size * 1.3}px; height: ${size * 1.3}px; left: 50%; top: 50%; transform: translate(-50%, -50%); border-radius: 50%; border: 1.5px solid #EF4444; opacity: 0.3; animation: cyclone-radar-pulse 2s ease-out infinite; pointer-events: none;"></div>
        <svg width="${size}" height="${size}" viewBox="0 0 100 100" style="animation: cyclone-spin 2s linear infinite; filter: drop-shadow(0 0 4px rgba(239,68,68,0.5));">
          <path d="M50,18 C68,18 82,32 82,50 C82,58 79,65 74,70 C70,74 64,72 62,68 C58,62 68,58 70,50 C70,38 62,30 50,30 C48,30 46,28 46,26 C46,22 48,18 50,18 Z" fill="#EF4444"/>
          <path d="M50,82 C32,82 18,68 18,50 C18,42 21,35 26,30 C30,26 36,28 38,32 C42,38 32,42 30,50 C30,62 38,70 50,70 C52,70 54,72 54,74 C54,78 52,82 50,82 Z" fill="#EF4444"/>
          <path d="M62,68 C58,72 52,72 48,68 C44,64 44,58 48,54 L50,30 C42,34 36,42 36,50 C36,60 44,66 50,66 C56,66 60,62 62,58 Z" fill="#B91C1C" opacity="0.6"/>
          <path d="M38,32 C42,28 48,28 52,32 C56,36 56,42 52,46 L50,70 C58,66 64,58 64,50 C64,40 56,34 50,34 C44,34 40,38 38,42 Z" fill="#B91C1C" opacity="0.6"/>
          <circle cx="50" cy="50" r="7" fill="white"/>
        </svg>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2]
  });
};

// Water quality station icon
export const createWaterQualityIcon = (wqi = 80) => {
  const color = wqi > 80 ? '#10B981' : wqi > 65 ? '#F59E0B' : '#EF4444';
  return L.divIcon({
    className: 'custom-wq-marker',
    html: `
      <div style="width: 24px; height: 24px; border-radius: 8px; background: #0B2447; border: 2px solid ${color}; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 8px ${color};">
        <span style="font-size: 10px; font-weight: bold; color: ${color};">WQ</span>
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12]
  });
};
