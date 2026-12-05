import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { sampleWeatherAtPoint } from '../../services/radarService';

const SAMPLE_RES = 64;
const TILE_SIZE = 256;

const PRECIP_STOPS = [
  { val: 0.08, r: 125, g: 211, b: 252, a: 95 },  // Light drizzle / mist (#7dd3fc)
  { val: 0.4,  r: 56,  g: 189, b: 248, a: 165 }, // Light rain
  { val: 1.5,  r: 37,  g: 99,  b: 235, a: 205 }, // Moderate rain (#2563eb)
  { val: 4.0,  r: 147, g: 51,  b: 234, a: 220 }, // Heavy convective (#9333ea)
  { val: 8.0,  r: 239, g: 68,  b: 68,  a: 235 }, // Heavy rain core (#ef4444)
  { val: 14.0, r: 251, g: 191, b: 36,  a: 245 }, // Extreme rain (#fbbf24)
];

function lerpColor(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
    a[3] + (b[3] - a[3]) * t,
  ];
}

function getPrecipRGBA(precip, snowfall, cloudCover) {
  let cr = 0;
  let cg = 0;
  let cb = 0;
  let ca = 0;

  // Base cloud deck
  if (cloudCover > 22) {
    const cloudNorm = Math.min(1, (cloudCover - 22) / 78);
    cr = 238;
    cg = 245;
    cb = 255;
    ca = Math.round(cloudNorm * cloudNorm * 112);
  }

  // Snow overlay
  if (snowfall >= 0.05 && snowfall * 6 >= precip * 0.45) {
    const snowNorm = Math.min(1, snowfall / 2.5);
    const sr = Math.round(212 + 43 * snowNorm);
    const sg = Math.round(238 + 17 * snowNorm);
    const sb = 255;
    const sa = Math.round(135 + 100 * snowNorm);
    const blend = Math.min(1, sa / 255 + 0.15);
    return [
      Math.round(cr * (1 - blend) + sr * blend),
      Math.round(cg * (1 - blend) + sg * blend),
      Math.round(cb * (1 - blend) + sb * blend),
      Math.max(ca, sa),
    ];
  }

  // Liquid precipitation overlay
  if (precip >= PRECIP_STOPS[0].val) {
    let pr = PRECIP_STOPS[0].r;
    let pg = PRECIP_STOPS[0].g;
    let pb = PRECIP_STOPS[0].b;
    let pa = PRECIP_STOPS[0].a;

    if (precip >= PRECIP_STOPS[PRECIP_STOPS.length - 1].val) {
      const last = PRECIP_STOPS[PRECIP_STOPS.length - 1];
      pr = last.r;
      pg = last.g;
      pb = last.b;
      pa = last.a;
    } else {
      for (let i = 0; i < PRECIP_STOPS.length - 1; i++) {
        const s0 = PRECIP_STOPS[i];
        const s1 = PRECIP_STOPS[i + 1];
        if (precip >= s0.val && precip <= s1.val) {
          const t = (precip - s0.val) / (s1.val - s0.val);
          const mixed = lerpColor(
            [s0.r, s0.g, s0.b, s0.a],
            [s1.r, s1.g, s1.b, s1.a],
            t
          );
          pr = mixed[0];
          pg = mixed[1];
          pb = mixed[2];
          pa = mixed[3];
          break;
        }
      }
    }

    const pAlpha = pa / 255;
    const outR = Math.round(cr * (1 - pAlpha) + pr * pAlpha);
    const outG = Math.round(cg * (1 - pAlpha) + pg * pAlpha);
    const outB = Math.round(cb * (1 - pAlpha) + pb * pAlpha);
    return [outR, outG, outB, Math.max(ca, Math.round(pa))];
  }

  return [cr, cg, cb, ca];
}

function drawTileCanvas(canvas, coords, gridData, hourIndex, scratch) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
  if (!gridData || !gridData.hourlyGrids || gridData.hourlyGrids.length === 0) {
    return;
  }

  const { imgData, scratchCanvas, scratchCtx } = scratch;
  const data = imgData.data;
  const nTiles = Math.pow(2, coords.z);

  for (let py = 0; py < SAMPLE_RES; py++) {
    const normY = (coords.y + (py + 0.5) / SAMPLE_RES) / nTiles;
    const outOfBoundsY = normY < 0 || normY > 1;
    let lat = 0;
    if (!outOfBoundsY) {
      const mercN = Math.PI - 2 * Math.PI * normY;
      lat = (180 / Math.PI) * Math.atan(Math.sinh(mercN));
    }

    for (let px = 0; px < SAMPLE_RES; px++) {
      const offset = (py * SAMPLE_RES + px) * 4;
      if (outOfBoundsY) {
        data[offset] = 0;
        data[offset + 1] = 0;
        data[offset + 2] = 0;
        data[offset + 3] = 0;
        continue;
      }

      const normX = (coords.x + (px + 0.5) / SAMPLE_RES) / nTiles;
      const lng = normX * 360 - 180;
      const { precipitation, snowfall, cloudCover } = sampleWeatherAtPoint(
        gridData,
        hourIndex,
        lat,
        lng,
        true
      );
      const [r, g, b, a] = getPrecipRGBA(precipitation, snowfall, cloudCover);
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = a;
    }
  }

  scratchCtx.putImageData(imgData, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(scratchCanvas, 0, 0, TILE_SIZE, TILE_SIZE);
}

/**
 * Leaflet GridLayer rendering the animated global 48h precipitation & cloud forecast.
 */
export default function PrecipitationForecastLayer({
  gridData,
  hourIndex = 0,
  opacity = 0.85,
  zIndex = 295,
}) {
  const map = useMap();
  const stateRef = useRef({ gridData, hourIndex });
  const layerRef = useRef(null);
  const scratchRef = useRef(null);

  stateRef.current = { gridData, hourIndex };

  useEffect(() => {
    if (!map) return;

    if (!scratchRef.current) {
      const scratchCanvas = document.createElement('canvas');
      scratchCanvas.width = SAMPLE_RES;
      scratchCanvas.height = SAMPLE_RES;
      const scratchCtx = scratchCanvas.getContext('2d');
      const imgData = scratchCtx.createImageData(SAMPLE_RES, SAMPLE_RES);
      scratchRef.current = { scratchCanvas, scratchCtx, imgData };
    }

    const PrecipGridLayer = L.GridLayer.extend({
      createTile(coords) {
        const tile = document.createElement('canvas');
        const size = this.getTileSize();
        tile.width = size.x;
        tile.height = size.y;
        const { gridData: currentGrid, hourIndex: currentHour } = stateRef.current;
        drawTileCanvas(tile, coords, currentGrid, currentHour, scratchRef.current);
        return tile;
      },
    });

    const layer = new PrecipGridLayer({
      tileSize: TILE_SIZE,
      opacity,
      zIndex,
      updateWhenIdle: false,
      keepBuffer: 2,
    });

    layer.addTo(map);
    layerRef.current = layer;

    return () => {
      if (map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
      layerRef.current = null;
    };
  }, [map, zIndex]);

  // Smooth in-place redraw of all active tiles when frame or grid changes (zero flicker)
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || !scratchRef.current) return;

    const rafId = requestAnimationFrame(() => {
      const tiles = layer._tiles;
      if (!tiles) return;
      Object.keys(tiles).forEach((key) => {
        const entry = tiles[key];
        if (entry?.el && entry?.coords) {
          drawTileCanvas(entry.el, entry.coords, gridData, hourIndex, scratchRef.current);
        }
      });
    });

    return () => cancelAnimationFrame(rafId);
  }, [gridData, hourIndex]);

  useEffect(() => {
    if (layerRef.current) {
      layerRef.current.setOpacity(opacity);
    }
  }, [opacity]);

  return null;
}

