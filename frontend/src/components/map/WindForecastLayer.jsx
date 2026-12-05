import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { sampleWindAtPoint } from '../../services/radarService';

const SAMPLE_RES = 48;
const TILE_SIZE = 256;
const PARTICLE_COUNT = 750;

// Zoom Earth Wind Speed Color Scale (km/h)
const WIND_STOPS = [
  { val: 0,   r: 76,  g: 29,  b: 149, a: 175 }, // Calm deep indigo (#4c1d95)
  { val: 14,  r: 37,  g: 99,  b: 235, a: 185 }, // Light breeze royal blue (#2563eb)
  { val: 28,  r: 6,   g: 182, b: 212, a: 190 }, // Gentle/moderate cyan (#06b6d4)
  { val: 42,  r: 45,  g: 212, b: 191, a: 195 }, // Fresh turquoise (#2dd4bf)
  { val: 58,  r: 250, g: 204, b: 21,  a: 205 }, // Strong yellow (#facc15)
  { val: 78,  r: 249, g: 115, b: 22,  a: 215 }, // Gale orange (#f97316)
  { val: 100, r: 239, g: 68,  b: 68,  a: 225 }, // Storm red (#ef4444)
  { val: 125, r: 131, g: 24,  b: 67,  a: 235 }, // Hurricane magenta (#831843)
];

function getWindRGBA(speed) {
  if (speed <= WIND_STOPS[0].val) {
    const s = WIND_STOPS[0];
    return [s.r, s.g, s.b, s.a];
  }
  const last = WIND_STOPS[WIND_STOPS.length - 1];
  if (speed >= last.val) {
    return [last.r, last.g, last.b, last.a];
  }
  for (let i = 0; i < WIND_STOPS.length - 1; i++) {
    const s0 = WIND_STOPS[i];
    const s1 = WIND_STOPS[i + 1];
    if (speed >= s0.val && speed <= s1.val) {
      const t = (speed - s0.val) / (s1.val - s0.val);
      return [
        Math.round(s0.r + (s1.r - s0.r) * t),
        Math.round(s0.g + (s1.g - s0.g) * t),
        Math.round(s0.b + (s1.b - s0.b) * t),
        Math.round(s0.a + (s1.a - s0.a) * t),
      ];
    }
  }
  return [last.r, last.g, last.b, last.a];
}

function drawWindTileCanvas(canvas, coords, gridData, hourIndex, useGusts, scratch) {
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
      const { speed } = sampleWindAtPoint(gridData, hourIndex, lat, lng, useGusts, true);
      const [r, g, b, a] = getWindRGBA(speed);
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
 * Zoom Earth-style Wind Speed & Gusts Forecast Layer:
 * 1) Smoothed Leaflet GridLayer heatmap (indigo -> blue -> cyan -> yellow -> orange -> red)
 * 2) Animated 60fps flowing wind streamline particles advected by (u, v) wind vectors
 */
export default function WindForecastLayer({
  gridData,
  hourIndex = 0,
  useGusts = false,
  opacity = 0.85,
  zIndex = 294,
}) {
  const map = useMap();
  const stateRef = useRef({ gridData, hourIndex, useGusts, opacity });
  const layerRef = useRef(null);
  const scratchRef = useRef(null);

  stateRef.current = { gridData, hourIndex, useGusts, opacity };

  // 1. Smoothed Wind Speed Heatmap GridLayer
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

    const WindGridLayer = L.GridLayer.extend({
      createTile(coords) {
        const tile = document.createElement('canvas');
        const size = this.getTileSize();
        tile.width = size.x;
        tile.height = size.y;
        const { gridData: g, hourIndex: h, useGusts: gu } = stateRef.current;
        drawWindTileCanvas(tile, coords, g, h, gu, scratchRef.current);
        return tile;
      },
    });

    const layer = new WindGridLayer({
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

  // Smooth in-place tile redraw when forecast hour, model, or speed/gusts mode changes
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || !scratchRef.current) return;

    const rafId = requestAnimationFrame(() => {
      const tiles = layer._tiles;
      if (!tiles) return;
      Object.keys(tiles).forEach((key) => {
        const entry = tiles[key];
        if (entry?.el && entry?.coords) {
          drawWindTileCanvas(
            entry.el,
            entry.coords,
            gridData,
            hourIndex,
            useGusts,
            scratchRef.current
          );
        }
      });
    });

    return () => cancelAnimationFrame(rafId);
  }, [gridData, hourIndex, useGusts]);

  useEffect(() => {
    if (layerRef.current) {
      layerRef.current.setOpacity(opacity);
    }
  }, [opacity]);

  // 2. Animated Wind Streamline Particles Canvas
  useEffect(() => {
    if (!map) return;
    const container = map.getContainer();
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.style.position = 'absolute';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '410';
    container.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    let width = container.clientWidth || 800;
    let height = container.clientHeight || 600;

    const syncSize = () => {
      width = container.clientWidth || 800;
      height = container.clientHeight || 600;
      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);
    };
    syncSize();

    const particles = Array.from({ length: PARTICLE_COUNT }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      age: Math.floor(Math.random() * 75),
      maxAge: 55 + Math.floor(Math.random() * 45),
    }));

    const resetParticle = (p) => {
      p.x = Math.random() * width;
      p.y = Math.random() * height;
      p.age = 0;
      p.maxAge = 55 + Math.floor(Math.random() * 45);
    };

    let animId = null;
    let isMoving = false;

    const onMoveStart = () => {
      isMoving = true;
      ctx.clearRect(0, 0, width, height);
    };
    const onMoveEnd = () => {
      isMoving = false;
      particles.forEach(resetParticle);
    };

    map.on('movestart zoomstart', onMoveStart);
    map.on('moveend zoomend', onMoveEnd);
    map.on('resize', syncSize);

    const tick = () => {
      const { gridData: currentGrid, hourIndex: currentHour, useGusts: gu, opacity: op } =
        stateRef.current;

      if (!isMoving && currentGrid && currentGrid.hourlyGrids?.length) {
        // Fade previous frame smoothly to create glowing wind streamline tails
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
        ctx.fillRect(0, 0, width, height);

        ctx.globalCompositeOperation = 'source-over';
        ctx.lineWidth = 1.35;
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.85, 0.45 + op * 0.4)})`;

        ctx.beginPath();
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (p.age >= p.maxAge || p.x < 0 || p.x > width || p.y < 0 || p.y > height) {
            resetParticle(p);
          }

          const latlng = map.containerPointToLatLng([p.x, p.y]);
          const { u, v, speed } = sampleWindAtPoint(
            currentGrid,
            currentHour,
            latlng.lat,
            latlng.lng,
            gu,
            false
          );

          // Scale screen velocity cleanly from km/h (u: east+, v: north+ -> canvas y is down-)
          const stepScale = 0.045 + Math.min(0.055, speed * 0.0005);
          const dx = u * stepScale;
          const dy = -v * stepScale;

          const nx = p.x + dx;
          const ny = p.y + dy;

          if (Math.abs(dx) + Math.abs(dy) > 0.15) {
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(nx, ny);
          }

          p.x = nx;
          p.y = ny;
          p.age += 1;
        }
        ctx.stroke();
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      map.off('movestart zoomstart', onMoveStart);
      map.off('moveend zoomend', onMoveEnd);
      map.off('resize', syncSize);
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [map]);

  return null;
}
