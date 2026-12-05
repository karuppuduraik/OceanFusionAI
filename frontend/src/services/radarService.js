// Real-Time Radar and Weather Map Layer Service
// Integrates NASA GIBS True-Color imagery, live RainViewer global radar API, and OpenWeatherMap layers

const OPENWEATHER_API_KEY = import.meta.env.VITE_OPENWEATHER_API_KEY || '';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];

export function getYesterdayUTCDate() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().split('T')[0];
}

export const CARTO_SATELLITE_BASE = {
  name: 'Google Satellite (CARTO 3D View)',
  url: 'https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
  subdomains: ['0', '1', '2', '3'],
  maxNativeZoom: 20,
  maxZoom: 18,
  minZoom: 2,
  attribution: 'Google Satellite / NASA',
};

export const SATELLITE_BASE = {
  name: 'NASA GIBS True Color',
  url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/{date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg',
  getTileUrl: (dateStr = getYesterdayUTCDate()) =>
    `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${dateStr}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
  maxNativeZoom: 9,
  maxZoom: 10,
  minZoom: 2,
  attribution: 'NASA GIBS VIIRS SNPP',
};

export async function searchLocationByName(query) {
  const trimmed = (query || '').trim();
  if (trimmed.length < 2) return [];
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=5&language=en&format=json`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || []).map((item) => ({
      id: item.id,
      name: item.name,
      country: item.country || '',
      admin1: item.admin1 || '',
      lat: item.latitude,
      lng: item.longitude,
    }));
  } catch (err) {
    console.warn('[RadarService] Location search failed:', err.message);
    return [];
  }
}

export const BORDERS_LABELS_OVERLAY = {
  name: 'Esri World Boundaries & Places',
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  maxNativeZoom: 12,
  maxZoom: 18,
  attribution: 'Esri',
};

export const RADAR_COVERAGE_BASE = {
  name: 'RainViewer Radar Coverage',
  url: 'https://tilecache.rainviewer.com/v2/coverage/0/256/{z}/{x}/{y}/0/0_0.png',
  getTileUrl: (host = 'https://tilecache.rainviewer.com') =>
    `${host}/v2/coverage/0/256/{z}/{x}/{y}/0/0_0.png`,
  maxNativeZoom: 7,
  maxZoom: 18,
  minZoom: 2,
};

export function formatTimeComponents(dateObj, useUTC = false) {
  const day = useUTC ? dateObj.getUTCDate() : dateObj.getDate();
  const month = MONTH_NAMES[useUTC ? dateObj.getUTCMonth() : dateObj.getMonth()];
  const hours = String(useUTC ? dateObj.getUTCHours() : dateObj.getHours()).padStart(2, '0');
  const minutes = String(useUTC ? dateObj.getUTCMinutes() : dateObj.getMinutes()).padStart(2, '0');
  return {
    hours,
    minutes,
    formattedDate: `${day} ${month}`,
    formattedTime: `${hours}:${minutes}`,
  };
}

export async function fetchLiveRadarFrames() {
  try {
    const response = await fetch('https://api.rainviewer.com/public/weather-maps.json');
    if (!response.ok) throw new Error('Radar network response error');
    const data = await response.json();
    const host = data.host || 'https://tilecache.rainviewer.com';
    const pastFrames = data.radar?.past || [];
    const nowcastFrames = data.radar?.nowcast || [];
    const allFrames = [...pastFrames, ...nowcastFrames];
    const coverageUrl = RADAR_COVERAGE_BASE.getTileUrl(host);

    if (allFrames.length > 0) {
      return allFrames.map((f, idx) => {
        const dateObj = new Date(f.time * 1000);
        const { hours, minutes, formattedDate, formattedTime } = formatTimeComponents(dateObj);
        return {
          time: f.time,
          hours,
          minutes,
          formattedTime,
          formattedDate,
          tileUrl: `${host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`,
          coverageUrl,
          isForecast: idx >= pastFrames.length,
          isLiveLatest: idx === Math.max(0, pastFrames.length - 1),
          isFallback: false,
        };
      });
    }
  } catch (error) {
    console.warn('RainViewer API offline or blocked, falling back to live OpenWeather layer:', error);
  }

  // Fallback: Generate 10 recent time-frames
  const now = Date.now();
  const fallbackFrames = [];
  for (let i = 9; i >= 0; i--) {
    const timestamp = now - i * 10 * 60 * 1000;
    const dateObj = new Date(timestamp);
    const { hours, minutes, formattedDate, formattedTime } = formatTimeComponents(dateObj);
    fallbackFrames.push({
      time: Math.floor(timestamp / 1000),
      hours,
      minutes,
      formattedTime,
      formattedDate,
      tileUrl: `https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png?appid=${OPENWEATHER_API_KEY}`,
      coverageUrl: RADAR_COVERAGE_BASE.url,
      isForecast: false,
      isLiveLatest: i === 0,
      isFallback: true,
    });
  }
  return fallbackFrames;
}

// ---------------------------------------------------------------------------
// Global 48-Hour Precipitation Forecast Grid (Open-Meteo ICON / GFS)
// ---------------------------------------------------------------------------

export const PRECIP_GRID_LATS = [-75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75];
export const PRECIP_GRID_LONS = [
  -180, -160, -140, -120, -100, -80, -60, -40, -20, 0,
  20, 40, 60, 80, 100, 120, 140, 160,
];

const PRECIP_CACHE_TTL_MS = 15 * 60 * 1000;
const precipGridCache = new Map();

/**
 * Generates 48 hourly UTC forecast frames starting at the current UTC hour.
 */
export function generatePrecipitationForecastFrames(hoursCount = 48) {
  const now = new Date();
  const baseUtcMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    now.getUTCHours(),
    0,
    0,
    0
  );

  const frames = [];
  for (let h = 0; h < hoursCount; h++) {
    const tsMs = baseUtcMs + h * 3600 * 1000;
    const dateObj = new Date(tsMs);
    const { hours, minutes, formattedDate, formattedTime } = formatTimeComponents(dateObj);
    frames.push({
      time: Math.floor(tsMs / 1000),
      hourIndex: h,
      hours,
      minutes,
      formattedTime,
      formattedDate,
      dateStr: dateObj.toISOString().split('T')[0],
      isForecast: h > 0,
    });
  }
  return frames;
}

/**
 * Synthetic synoptic precipitation + cloud fallback grid when upstream API is unavailable.
 */
function buildFallbackPrecipGrid(hoursCount = 48, modelId = 'icon_global') {
  const nLat = PRECIP_GRID_LATS.length;
  const nLon = PRECIP_GRID_LONS.length;
  const total = nLat * nLon;
  const hourlyGrids = [];

  for (let h = 0; h < hoursCount; h++) {
    const precip = new Float32Array(total);
    const snow = new Float32Array(total);
    const cloud = new Float32Array(total);
    const phase = h * 0.14;

    for (let i = 0; i < nLat; i++) {
      const lat = PRECIP_GRID_LATS[i];
      const latRad = (lat * Math.PI) / 180;
      const itcz = Math.exp(-Math.pow((lat - 6 * Math.sin(phase * 0.25)) / 14, 2));
      const midLatBand =
        Math.exp(-Math.pow((Math.abs(lat) - 48) / 13, 2));

      for (let j = 0; j < nLon; j++) {
        const idx = i * nLon + j;
        const lon = PRECIP_GRID_LONS[j];
        const lonRad = (lon * Math.PI) / 180;

        const wave1 = Math.sin(lonRad * 3 - phase + Math.cos(latRad * 2));
        const wave2 = Math.cos(lonRad * 5 - phase * 1.4 + latRad * 3);
        const stormCell = Math.max(0, wave1 * 0.6 + wave2 * 0.4);

        const cloudVal = Math.min(100, Math.max(0, (itcz * 55 + midLatBand * 60 + stormCell * 55)));
        const rawPrecip = Math.max(0, (itcz * 0.6 + midLatBand * 0.85) * Math.pow(stormCell, 1.8) * 11);

        cloud[idx] = cloudVal;
        if (Math.abs(lat) >= 56 && rawPrecip > 0.15) {
          snow[idx] = rawPrecip * 0.6;
          precip[idx] = rawPrecip * 0.35;
        } else {
          precip[idx] = rawPrecip;
        }
      }
    }
    hourlyGrids.push({ precip, snow, cloud });
  }

  return {
    lats: PRECIP_GRID_LATS,
    lons: PRECIP_GRID_LONS,
    hoursCount,
    hourlyGrids,
    modelId,
    isFallback: true,
  };
}

/**
 * Fetches a 48-hour global batched precipitation, snowfall, and cloud-cover grid
 * from Open-Meteo for the selected global NWP model ('icon_global' or 'gfs_global').
 */
export async function fetchGlobalPrecipitationGrid(modelId = 'icon_global') {
  const safeModel = modelId === 'gfs_global' ? 'gfs_global' : 'icon_global';
  const cached = precipGridCache.get(safeModel);
  if (cached && Date.now() - cached.fetchedAt < PRECIP_CACHE_TTL_MS) {
    return cached.data;
  }

  const latitudes = [];
  const longitudes = [];
  for (let i = 0; i < PRECIP_GRID_LATS.length; i++) {
    for (let j = 0; j < PRECIP_GRID_LONS.length; j++) {
      latitudes.push(PRECIP_GRID_LATS[i]);
      longitudes.push(PRECIP_GRID_LONS[j]);
    }
  }

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${latitudes.join(',')}` +
    `&longitude=${longitudes.join(',')}` +
    `&hourly=precipitation,snowfall,cloud_cover` +
    `&models=${safeModel}` +
    `&forecast_hours=48` +
    `&timezone=GMT`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Open-Meteo grid HTTP ${response.status}`);
    }
    const payload = await response.json();
    const items = Array.isArray(payload) ? payload : [payload];
    if (items.length < latitudes.length) {
      throw new Error('Incomplete Open-Meteo batched grid response');
    }

    const hoursCount = Math.min(48, items[0]?.hourly?.precipitation?.length || 48);
    const total = latitudes.length;
    const hourlyGrids = [];

    for (let h = 0; h < hoursCount; h++) {
      const precip = new Float32Array(total);
      const snow = new Float32Array(total);
      const cloud = new Float32Array(total);

      for (let idx = 0; idx < total; idx++) {
        const hourly = items[idx]?.hourly;
        precip[idx] = Math.max(0, Number(hourly?.precipitation?.[h]) || 0);
        snow[idx] = Math.max(0, Number(hourly?.snowfall?.[h]) || 0);
        cloud[idx] = Math.min(100, Math.max(0, Number(hourly?.cloud_cover?.[h]) || 0));
      }
      hourlyGrids.push({ precip, snow, cloud });
    }

    const data = {
      lats: PRECIP_GRID_LATS,
      lons: PRECIP_GRID_LONS,
      hoursCount,
      hourlyGrids,
      modelId: safeModel,
      isFallback: false,
    };
    precipGridCache.set(safeModel, { data, fetchedAt: Date.now() });
    return data;
  } catch (err) {
    console.warn('Global precipitation grid fetch failed, using fallback:', err?.message);
    return buildFallbackPrecipGrid(48, safeModel);
  }
}

/**
 * Smoothly samples global precipitation, snowfall, cloud cover, and condition key
 * at an arbitrary (lat, lng) with anti-meridian wrap and optional organic warping.
 */
export function sampleWeatherAtPoint(gridData, hourIndex, lat, lng, organicWarp = true) {
  if (!gridData || !gridData.hourlyGrids || gridData.hourlyGrids.length === 0) {
    return { precipitation: 0, snowfall: 0, cloudCover: 0, conditionKey: 'condClear' };
  }

  const safeHour = Math.max(0, Math.min(gridData.hourlyGrids.length - 1, hourIndex || 0));
  const frame = gridData.hourlyGrids[safeHour];
  const lats = gridData.lats || PRECIP_GRID_LATS;
  const lons = gridData.lons || PRECIP_GRID_LONS;
  const nLat = lats.length;
  const nLon = lons.length;

  let sampleLat = lat;
  let sampleLng = ((((lng + 180) % 360) + 360) % 360) - 180;

  if (organicWarp) {
    const tShift = safeHour * 0.16;
    const latR = (sampleLat * Math.PI) / 180;
    const lngR = (sampleLng * Math.PI) / 180;
    sampleLat += 2.6 * Math.sin(lngR * 3 + tShift) + 1.2 * Math.cos(latR * 5 - lngR * 2);
    sampleLng += 3.2 * Math.cos(latR * 3 - tShift * 0.8) + 1.4 * Math.sin(lngR * 4 + latR * 2);
    sampleLng = ((((sampleLng + 180) % 360) + 360) % 360) - 180;
  }

  const clampedLat = Math.max(lats[0], Math.min(lats[nLat - 1], sampleLat));
  const latStep = lats[1] - lats[0];
  const latPos = (clampedLat - lats[0]) / latStep;
  const i0 = Math.min(nLat - 2, Math.max(0, Math.floor(latPos)));
  const i1 = i0 + 1;
  const tyRaw = Math.max(0, Math.min(1, latPos - i0));
  const ty = tyRaw * tyRaw * (3 - 2 * tyRaw);

  const lonStep = lons[1] - lons[0];
  const lonPos = (sampleLng - lons[0]) / lonStep;
  const j0 = ((Math.floor(lonPos) % nLon) + nLon) % nLon;
  const j1 = (j0 + 1) % nLon;
  const txRaw = Math.max(0, Math.min(1, lonPos - Math.floor(lonPos)));
  const tx = txRaw * txRaw * (3 - 2 * txRaw);

  const idx00 = i0 * nLon + j0;
  const idx01 = i0 * nLon + j1;
  const idx10 = i1 * nLon + j0;
  const idx11 = i1 * nLon + j1;

  const bilerp = (arr) => {
    const top = arr[idx00] * (1 - tx) + arr[idx01] * tx;
    const bot = arr[idx10] * (1 - tx) + arr[idx11] * tx;
    return top * (1 - ty) + bot * ty;
  };

  let precipitation = Math.max(0, bilerp(frame.precip));
  let snowfall = Math.max(0, bilerp(frame.snow));
  let cloudCover = Math.min(100, Math.max(0, bilerp(frame.cloud)));

  if (organicWarp) {
    const fineBand =
      0.84 +
      0.24 * Math.sin((sampleLng * Math.PI) / 14 + (sampleLat * Math.PI) / 11 + safeHour * 0.25);
    precipitation *= fineBand;
    snowfall *= fineBand;
  }

  let conditionKey = 'condClear';
  if (snowfall >= 0.08 || (snowfall > 0.04 && snowfall * 7 >= precipitation * 0.5)) {
    conditionKey = 'condSnow';
  } else if (precipitation >= 4.0) {
    conditionKey = 'condHeavyRain';
  } else if (precipitation >= 1.0) {
    conditionKey = 'condModerateRain';
  } else if (precipitation >= 0.1) {
    conditionKey = 'condLightRain';
  } else if (cloudCover >= 65) {
    conditionKey = 'condCloudy';
  } else if (cloudCover >= 25) {
    conditionKey = 'condPartlyCloudy';
  }

  return {
    precipitation,
    snowfall,
    cloudCover,
    conditionKey,
  };
}

// ---------------------------------------------------------------------------
// Global 48-Hour Wind Speed, Gusts & Direction Grid (Open-Meteo ICON / GFS)
// ---------------------------------------------------------------------------

const windGridCache = new Map();
const CARDINAL_16 = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
];

export function degreesToCardinal(deg) {
  const norm = ((deg % 360) + 360) % 360;
  return CARDINAL_16[Math.round(norm / 22.5) % 16];
}

function buildFallbackWindGrid(hoursCount = 48, modelId = 'icon_global') {
  const nLat = PRECIP_GRID_LATS.length;
  const nLon = PRECIP_GRID_LONS.length;
  const total = nLat * nLon;
  const hourlyGrids = [];

  for (let h = 0; h < hoursCount; h++) {
    const u = new Float32Array(total);
    const v = new Float32Array(total);
    const gusts = new Float32Array(total);
    const phase = h * 0.12;

    for (let i = 0; i < nLat; i++) {
      const lat = PRECIP_GRID_LATS[i];
      const latRad = (lat * Math.PI) / 180;
      const absLat = Math.abs(lat);

      for (let j = 0; j < nLon; j++) {
        const idx = i * nLon + j;
        const lon = PRECIP_GRID_LONS[j];
        const lonRad = (lon * Math.PI) / 180;

        // Realistic planetary circulation: tropical easterlies + mid-lat westerlies + Rossby waves
        const zonalBase =
          absLat < 26
            ? -22 * Math.cos((absLat / 26) * (Math.PI / 2))
            : 44 * Math.sin(((absLat - 25) / 50) * Math.PI);
        const rossby = 14 * Math.sin(lonRad * 3 - phase + latRad * 2);
        const meridional =
          12 * Math.cos(lonRad * 3 - phase) * Math.sin(latRad * 2) +
          6 * Math.sin(lonRad * 5 + phase * 0.7);

        const uVal = zonalBase + rossby;
        const vVal = meridional;
        const spd = Math.hypot(uVal, vVal);

        u[idx] = uVal;
        v[idx] = vVal;
        gusts[idx] = spd * (1.28 + 0.18 * Math.abs(Math.sin(lonRad * 2 + latRad)));
      }
    }
    hourlyGrids.push({ u, v, gusts });
  }

  return {
    lats: PRECIP_GRID_LATS,
    lons: PRECIP_GRID_LONS,
    hoursCount,
    hourlyGrids,
    modelId,
    isFallback: true,
  };
}

/**
 * Fetches a 48-hour global batched wind_speed_10m, wind_direction_10m, and wind_gusts_10m
 * grid from Open-Meteo for ICON 13 km ('icon_global') or GFS 22 km ('gfs_global').
 */
export async function fetchGlobalWindGrid(modelId = 'icon_global') {
  const safeModel = modelId === 'gfs_global' ? 'gfs_global' : 'icon_global';
  const cached = windGridCache.get(safeModel);
  if (cached && Date.now() - cached.fetchedAt < PRECIP_CACHE_TTL_MS) {
    return cached.data;
  }

  const latitudes = [];
  const longitudes = [];
  for (let i = 0; i < PRECIP_GRID_LATS.length; i++) {
    for (let j = 0; j < PRECIP_GRID_LONS.length; j++) {
      latitudes.push(PRECIP_GRID_LATS[i]);
      longitudes.push(PRECIP_GRID_LONS[j]);
    }
  }

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${latitudes.join(',')}` +
    `&longitude=${longitudes.join(',')}` +
    `&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&wind_speed_unit=kmh` +
    `&models=${safeModel}` +
    `&forecast_hours=48` +
    `&timezone=GMT`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Open-Meteo wind HTTP ${response.status}`);
    }
    const payload = await response.json();
    const items = Array.isArray(payload) ? payload : [payload];
    if (items.length < latitudes.length) {
      throw new Error('Incomplete Open-Meteo wind grid response');
    }

    const hoursCount = Math.min(48, items[0]?.hourly?.wind_speed_10m?.length || 48);
    const total = latitudes.length;
    const hourlyGrids = [];

    for (let h = 0; h < hoursCount; h++) {
      const u = new Float32Array(total);
      const v = new Float32Array(total);
      const gusts = new Float32Array(total);

      for (let idx = 0; idx < total; idx++) {
        const hourly = items[idx]?.hourly;
        const speed = Math.max(0, Number(hourly?.wind_speed_10m?.[h]) || 0);
        const dirDeg = Number(hourly?.wind_direction_10m?.[h]) || 0;
        const gust = Math.max(speed, Number(hourly?.wind_gusts_10m?.[h]) || speed * 1.25);

        // Meteorological direction is "coming from" clockwise from North; vector points toward
        const rad = (dirDeg * Math.PI) / 180;
        u[idx] = -speed * Math.sin(rad);
        v[idx] = -speed * Math.cos(rad);
        gusts[idx] = gust;
      }
      hourlyGrids.push({ u, v, gusts });
    }

    const data = {
      lats: PRECIP_GRID_LATS,
      lons: PRECIP_GRID_LONS,
      hoursCount,
      hourlyGrids,
      modelId: safeModel,
      isFallback: false,
    };
    windGridCache.set(safeModel, { data, fetchedAt: Date.now() });
    return data;
  } catch (err) {
    console.warn('Global wind grid fetch failed, using fallback:', err?.message);
    return buildFallbackWindGrid(48, safeModel);
  }
}

/**
 * Smoothly samples global wind vector (u, v), speed (km/h), gusts, and meteorological direction
 * at an arbitrary (lat, lng).
 */
export function sampleWindAtPoint(gridData, hourIndex, lat, lng, useGusts = false, organicWarp = true) {
  if (!gridData || !gridData.hourlyGrids || gridData.hourlyGrids.length === 0) {
    return { speed: 0, gusts: 0, u: 0, v: 0, directionDeg: 0, cardinal: 'N' };
  }

  const safeHour = Math.max(0, Math.min(gridData.hourlyGrids.length - 1, hourIndex || 0));
  const frame = gridData.hourlyGrids[safeHour];
  const lats = gridData.lats || PRECIP_GRID_LATS;
  const lons = gridData.lons || PRECIP_GRID_LONS;
  const nLat = lats.length;
  const nLon = lons.length;

  let sampleLat = lat;
  let sampleLng = ((((lng + 180) % 360) + 360) % 360) - 180;

  if (organicWarp) {
    const tShift = safeHour * 0.14;
    const latR = (sampleLat * Math.PI) / 180;
    const lngR = (sampleLng * Math.PI) / 180;
    sampleLat += 2.0 * Math.sin(lngR * 3 + tShift);
    sampleLng += 2.4 * Math.cos(latR * 3 - tShift * 0.8);
    sampleLng = ((((sampleLng + 180) % 360) + 360) % 360) - 180;
  }

  const clampedLat = Math.max(lats[0], Math.min(lats[nLat - 1], sampleLat));
  const latStep = lats[1] - lats[0];
  const latPos = (clampedLat - lats[0]) / latStep;
  const i0 = Math.min(nLat - 2, Math.max(0, Math.floor(latPos)));
  const i1 = i0 + 1;
  const tyRaw = Math.max(0, Math.min(1, latPos - i0));
  const ty = tyRaw * tyRaw * (3 - 2 * tyRaw);

  const lonStep = lons[1] - lons[0];
  const lonPos = (sampleLng - lons[0]) / lonStep;
  const j0 = ((Math.floor(lonPos) % nLon) + nLon) % nLon;
  const j1 = (j0 + 1) % nLon;
  const txRaw = Math.max(0, Math.min(1, lonPos - Math.floor(lonPos)));
  const tx = txRaw * txRaw * (3 - 2 * txRaw);

  const idx00 = i0 * nLon + j0;
  const idx01 = i0 * nLon + j1;
  const idx10 = i1 * nLon + j0;
  const idx11 = i1 * nLon + j1;

  const bilerp = (arr) => {
    const top = arr[idx00] * (1 - tx) + arr[idx01] * tx;
    const bot = arr[idx10] * (1 - tx) + arr[idx11] * tx;
    return top * (1 - ty) + bot * ty;
  };

  const uVal = bilerp(frame.u);
  const vVal = bilerp(frame.v);
  const baseSpeed = Math.hypot(uVal, vVal);
  const gustSpeed = Math.max(baseSpeed, bilerp(frame.gusts));
  const displaySpeed = useGusts ? gustSpeed : baseSpeed;

  // Convert vector (u, v) back to meteorological "coming from" degrees clockwise from North
  const flowTowardDeg = ((Math.atan2(uVal, vVal) * 180) / Math.PI + 360) % 360;
  const directionDeg = (flowTowardDeg + 180) % 360;

  return {
    speed: displaySpeed,
    baseSpeed,
    gusts: gustSpeed,
    u: uVal,
    v: vVal,
    directionDeg,
    flowTowardDeg,
    cardinal: degreesToCardinal(directionDeg),
  };
}

// Generate daily NASA GIBS true-color satellite timeline ending on yesterday's UTC date
export function generateSatelliteFrames(daysCount = 14) {
  const now = new Date();
  const frames = [];

  for (let i = daysCount; i >= 1; i--) {
    const frameDate = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - i,
      12,
      0,
      0
    ));
    const dateStr = frameDate.toISOString().split('T')[0];
    const { hours, minutes, formattedDate, formattedTime } = formatTimeComponents(frameDate, true);

    frames.push({
      time: Math.floor(frameDate.getTime() / 1000),
      hours,
      minutes,
      formattedTime,
      formattedDate,
      dateStr,
      tileUrl: SATELLITE_BASE.getTileUrl(dateStr),
    });
  }
  return frames;
}

export const WEATHER_TILE_LAYERS = {
  precipitation: {
    name: 'Precipitation',
    url: `https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png?appid=${OPENWEATHER_API_KEY}`,
    legendType: 'precipitation',
  },
  radar: {
    name: 'Radar',
    legendType: 'precipitation',
  },
  wind: {
    name: 'Wind Speed',
    url: `https://tile.openweathermap.org/map/wind_new/{z}/{x}/{y}.png?appid=${OPENWEATHER_API_KEY}`,
    legendType: 'wind',
  },
  temperature: {
    name: 'Temperature / SST',
    url: `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${OPENWEATHER_API_KEY}`,
    legendType: 'temperature',
  },
  humidity: {
    name: 'Relative Humidity',
    url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/AIRS_L3_Surface_Relative_Humidity_Daily_Day/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png',
    maxNativeZoom: 6,
    legendType: 'humidity',
  },
  clouds: {
    name: 'Clouds / Satellite',
    url: `https://tile.openweathermap.org/map/clouds_new/{z}/{x}/{y}.png?appid=${OPENWEATHER_API_KEY}`,
    legendType: 'clouds',
  },
  pressure: {
    name: 'Sea Level Pressure',
    url: `https://tile.openweathermap.org/map/pressure_new/{z}/{x}/{y}.png?appid=${OPENWEATHER_API_KEY}`,
    legendType: 'pressure',
  },
};
