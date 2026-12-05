import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  useMap,
  useMapEvents,
  Pane
} from 'react-leaflet';
import {
  FiCompass,
  FiRadio,
  FiMapPin,
  FiX,
  FiDroplet,
  FiWind,
  FiThermometer,
  FiEye,
  FiCloudRain,
  FiChevronDown,
  FiSearch
} from 'react-icons/fi';

import { useLanguage } from '../context/LanguageContext';
import {
  fetchLiveRadarFrames,
  generateSatelliteFrames,
  generatePrecipitationForecastFrames,
  fetchGlobalPrecipitationGrid,
  sampleWeatherAtPoint,
  fetchGlobalWindGrid,
  sampleWindAtPoint,
  WEATHER_TILE_LAYERS,
  CARTO_SATELLITE_BASE,
  BORDERS_LABELS_OVERLAY,
  RADAR_COVERAGE_BASE,
  getYesterdayUTCDate,
  searchLocationByName
} from '../services/radarService';
import {
  fetchLiveWeatherPoint,
  fetchLiveMarinePoint,
  fetchAllStormLiveData
} from '../services/realOceanService';
import { fetchActiveStormsFromGDACS } from '../services/cycloneService';

import ZoomEarthTimeline from '../components/map/ZoomEarthTimeline';
import ZoomEarthLegend from '../components/map/ZoomEarthLegend';
import ZoomEarthStormMarker from '../components/map/ZoomEarthStormMarker';
import PrecipitationForecastLayer from '../components/map/PrecipitationForecastLayer';
import WindForecastLayer from '../components/map/WindForecastLayer';
import MapToolRail from '../components/MapToolRail';

// Controller component to handle explicit fly-to & zoom updates without fighting wheel zoom
function MapController({ flyTarget, onZoomSync }) {
  const map = useMap();

  useEffect(() => {
    if (flyTarget?.center && flyTarget?.zoom !== undefined) {
      map.flyTo(flyTarget.center, flyTarget.zoom, { duration: 1.1 });
    }
  }, [flyTarget, map]);

  useMapEvents({
    zoomend() {
      onZoomSync?.(map.getZoom());
    },
  });

  return null;
}

// Map Click & Hover Event Listener for Location Weather Inspector, Distance Ruler & Forecast Tooltip
function MapClickHandler({
  measureMode,
  onAddMeasurePoint,
  onInspectCoordinate,
  showHoverWeather,
  onHoverCoordinate,
}) {
  const rafRef = useRef(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useMapEvents({
    click(e) {
      const wrapped = e.latlng.wrap ? e.latlng.wrap() : e.latlng;
      const point = {
        lat: parseFloat(wrapped.lat.toFixed(2)),
        lng: parseFloat(wrapped.lng.toFixed(2)),
      };
      if (measureMode) {
        onAddMeasurePoint([point.lat, point.lng]);
      } else {
        onInspectCoordinate(point);
      }
    },
    mousemove(e) {
      if (!showHoverWeather || !onHoverCoordinate) return;
      const wrapped = e.latlng.wrap ? e.latlng.wrap() : e.latlng;
      const nextPayload = {
        lat: wrapped.lat,
        lng: wrapped.lng,
        x: e.containerPoint.x,
        y: e.containerPoint.y,
      };
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        onHoverCoordinate(nextPayload);
      });
    },
    mouseout() {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (onHoverCoordinate) onHoverCoordinate(null);
    },
  });
  return null;
}

// Haversine total geodesic path distance in km
function computePathDistanceKm(points) {
  if (!points || points.length < 2) return 0;
  const R = 6371;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const [lat1, lon1] = points[i - 1];
    const [lat2, lon2] = points[i];
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    total += R * c;
  }
  return total;
}

// Smooth iOS 17 / OriginOS translucent glass toggle switch
function GlassSwitch({ checked, onChange, ariaLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer items-center rounded-full border transition-all duration-300 ease-out active:scale-95 ${
        checked
          ? 'bg-gradient-to-r from-sky-400/90 to-blue-500/90 border-sky-300/80 shadow-[0_0_12px_rgba(56,189,248,0.45),inset_0_1px_1px_rgba(255,255,255,0.5)]'
          : 'bg-slate-900/15 dark:bg-white/10 border-white/50 dark:border-white/20 backdrop-blur-md shadow-inner'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-[0_2px_6px_rgba(15,23,42,0.28),inset_0_-1px_1px_rgba(0,0,0,0.06)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}

export default function OceanMapPage() {
  const { t, language } = useLanguage();
  const location = useLocation();

  // Default map viewport (global/Indian Ocean satellite overview)
  const initialCenter = location.state?.center || [15.0, 82.0];
  const initialZoom = location.state?.center ? 6 : 3;

  const [flyTarget, setFlyTarget] = useState({
    center: initialCenter,
    zoom: initialZoom,
    seq: 0,
  });
  const [displayZoom, setDisplayZoom] = useState(initialZoom);

  const flyTo = (center, zoom) => {
    setFlyTarget((prev) => ({ center, zoom, seq: prev.seq + 1 }));
    setDisplayZoom(zoom);
  };

  useEffect(() => {
    if (location.state?.center) {
      flyTo(location.state.center, 6);
    }
  }, [location.state]);

  // Layer and display state — default to CARTO Google Satellite View
  const [activeLayer, setActiveLayer] = useState('satellite');
  const [subOption, setSubOption] = useState(null);
  const [baseMap, setBaseMap] = useState('satellite');
  const [opacity, setOpacity] = useState(0.92);
  const [bordersVisible, setBordersVisible] = useState(true);
  const [radarCoverageVisible, setRadarCoverageVisible] = useState(true);
  const [buoysVisible, setBuoysVisible] = useState(false);
  const [stormVisible, setStormVisible] = useState(true);

  // Floating UI & Right-Side Tool Rail state
  const [isLayerDropdownOpen, setIsLayerDropdownOpen] = useState(false);
  const [activeToolPanel, setActiveToolPanel] = useState(null);
  const [measurePoints, setMeasurePoints] = useState([]);

  // CARTO-style Location Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);

  // Real-Time Radar timestamps & animation
  const [radarFrames, setRadarFrames] = useState([]);
  const [currentRadarFrameIndex, setCurrentRadarFrameIndex] = useState(0);

  // Global 48h Precipitation Forecast model, timeline frames & gridded data
  const [precipModel, setPrecipModel] = useState('icon_global');
  const [precipitationFrames, setPrecipitationFrames] = useState(() =>
    generatePrecipitationForecastFrames(48)
  );
  const [currentPrecipFrameIndex, setCurrentPrecipFrameIndex] = useState(0);
  const [precipGridData, setPrecipGridData] = useState(null);
  const [hoverForecast, setHoverForecast] = useState(null);
  const [windGridData, setWindGridData] = useState(null);
  const [windSubMode, setWindSubMode] = useState('speed');
  const [hoverWind, setHoverWind] = useState(null);

  // NASA GIBS Satellite frames & animation (defaulting to yesterday's UTC date)
  const [satelliteFrames, setSatelliteFrames] = useState(() => generateSatelliteFrames());
  const [currentSatFrameIndex, setCurrentSatFrameIndex] = useState(() => {
    const initial = generateSatelliteFrames();
    return Math.max(0, initial.length - 1);
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const playIntervalRef = useRef(null);

  // Click Inspector Card state
  const [inspectedLocation, setInspectedLocation] = useState(null);

  // Real-Time Active Storms from GDACS API
  const [activeStorms, setActiveStorms] = useState([]);
  const [stormsLoading, setStormsLoading] = useState(true);
  const [selectedStormId, setSelectedStormId] = useState(
    () => location.state?.selectedStormId || null
  );

  // Debounced geocoding search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      const results = await searchLocationByName(trimmed);
      if (!cancelled) {
        setSearchResults(results);
        setIsSearching(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  // Load real-time radar frames on mount
  useEffect(() => {
    async function loadRadar() {
      const frames = await fetchLiveRadarFrames();
      setRadarFrames(frames);
      if (frames.length > 0) {
        const latestLiveIdx = frames.findIndex((f) => f.isLiveLatest);
        setCurrentRadarFrameIndex(latestLiveIdx >= 0 ? latestLiveIdx : frames.length - 1);
      }
    }
    loadRadar();

    const interval = setInterval(() => {
      loadRadar();
      setSatelliteFrames(generateSatelliteFrames());
      setPrecipitationFrames(generatePrecipitationForecastFrames(48));
    }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch real-time active cyclones from GDACS on mount
  useEffect(() => {
    async function loadRealStorms() {
      setStormsLoading(true);
      try {
        const gdacsStorms = await fetchActiveStormsFromGDACS();
        if (gdacsStorms && gdacsStorms.length > 0) {
          const enriched = await fetchAllStormLiveData(gdacsStorms);
          setActiveStorms(enriched && enriched.length > 0 ? enriched : gdacsStorms);
        } else {
          setActiveStorms([]);
        }
      } catch (err) {
        console.warn('GDACS storm fetch error:', err);
        setActiveStorms([]);
      }
      setStormsLoading(false);
    }
    loadRealStorms();

    const stormInterval = setInterval(loadRealStorms, 10 * 60 * 1000);
    return () => clearInterval(stormInterval);
  }, []);

  // Load 48-hour global precipitation & cloud grid when Precipitation Forecast view is active
  useEffect(() => {
    if (activeLayer !== 'precipitation') {
      setHoverForecast(null);
      return;
    }
    let cancelled = false;
    setCurrentPrecipFrameIndex(0);
    setPrecipitationFrames(generatePrecipitationForecastFrames(48));
    fetchGlobalPrecipitationGrid(precipModel).then((data) => {
      if (!cancelled) {
        setPrecipGridData(data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeLayer, precipModel]);

  // Load 48-hour global wind speed, gusts & direction grid when Wind Forecast view is active
  useEffect(() => {
    if (activeLayer !== 'wind') {
      setHoverWind(null);
      return;
    }
    let cancelled = false;
    setCurrentPrecipFrameIndex(0);
    setPrecipitationFrames(generatePrecipitationForecastFrames(48));
    fetchGlobalWindGrid(precipModel).then((data) => {
      if (!cancelled) {
        setWindGridData(data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeLayer, precipModel]);

  const currentPrecipHour =
    precipitationFrames[currentPrecipFrameIndex]?.hourIndex ?? currentPrecipFrameIndex;

  const handleHoverCoordinate = useCallback(
    (coord) => {
      if (!coord) {
        setHoverForecast(null);
        setHoverWind(null);
        return;
      }
      if (activeLayer === 'precipitation' && precipGridData) {
        const sample = sampleWeatherAtPoint(
          precipGridData,
          currentPrecipHour,
          coord.lat,
          coord.lng,
          true
        );
        setHoverForecast({
          x: coord.x,
          y: coord.y,
          lat: coord.lat,
          lng: coord.lng,
          ...sample,
        });
        setHoverWind(null);
        return;
      }
      if (activeLayer === 'wind' && windGridData) {
        const wSample = sampleWindAtPoint(
          windGridData,
          currentPrecipHour,
          coord.lat,
          coord.lng,
          windSubMode === 'gusts',
          true
        );
        setHoverWind({
          x: coord.x,
          y: coord.y,
          ...wSample,
        });
        setHoverForecast(null);
        return;
      }
      setHoverForecast(null);
      setHoverWind(null);
    },
    [activeLayer, precipGridData, windGridData, windSubMode, currentPrecipHour]
  );

  // Handle Play/Pause animation (radar, satellite, precipitation, or wind forecast)
  useEffect(() => {
    const activeFrames =
      activeLayer === 'satellite'
        ? satelliteFrames
        : activeLayer === 'precipitation' || activeLayer === 'wind'
        ? precipitationFrames
        : radarFrames;
    if (isPlaying && activeFrames.length > 1) {
      playIntervalRef.current = setInterval(() => {
        if (activeLayer === 'satellite') {
          setCurrentSatFrameIndex((prev) => (prev < satelliteFrames.length - 1 ? prev + 1 : 0));
        } else if (activeLayer === 'precipitation' || activeLayer === 'wind') {
          setCurrentPrecipFrameIndex((prev) =>
            prev < precipitationFrames.length - 1 ? prev + 1 : 0
          );
        } else {
          setCurrentRadarFrameIndex((prev) => (prev < radarFrames.length - 1 ? prev + 1 : 0));
        }
      }, activeLayer === 'precipitation' || activeLayer === 'wind' ? 650 : 900);
    } else {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current);
    }
    return () => {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current);
    };
  }, [
    isPlaying,
    activeLayer,
    satelliteFrames.length,
    precipitationFrames.length,
    radarFrames.length,
  ]);

  // Quick region jump presets
  const jumpToRegion = (region) => {
    if (region === 'first-storm' && activeStorms.length > 0) {
      flyTo(activeStorms[0].position, 5);
    } else if (region === 'india') {
      flyTo([21.44, 76.62], 4);
    } else if (region === 'bayofbengal') {
      flyTo([15.0, 86.5], 5);
    } else if (region === 'arabiansea') {
      flyTo([16.5, 68.0], 5);
    } else if (region === 'pacific') {
      flyTo([17.5, 126.8], 4);
    } else if (region === 'atlantic') {
      flyTo([20.0, -60.0], 4);
    }
  };

  // Inspect coordinate on map click
  const handleInspectCoordinate = async ({ lat, lng }) => {
    setInspectedLocation({ lat, lng, loading: true });

    const [weather, marine] = await Promise.all([
      fetchLiveWeatherPoint(lat, lng),
      fetchLiveMarinePoint(lat, lng),
    ]);

    setInspectedLocation({
      lat,
      lng,
      loading: false,
      temperature: weather?.temperature ?? 27.5,
      humidity: weather?.humidity ?? 80,
      pressure: weather?.pressure ?? 1010,
      windSpeed: weather?.windSpeed ?? 20,
      windDirection: weather?.windDirection ?? 240,
      waveHeight: marine?.waveHeight ?? null,
    });
  };

  const handleSelectSearchedLocation = (loc) => {
    const center = [parseFloat(loc.lat.toFixed(2)), parseFloat(loc.lng.toFixed(2))];
    flyTo(center, 7);
    setSearchQuery(loc.name);
    setShowSearchDropdown(false);
    handleInspectCoordinate({ lat: center[0], lng: center[1] });
  };

  const handleToggleRailPanel = (panelId) => {
    setActiveToolPanel((prev) => (prev === panelId ? null : panelId));
  };

  const handleLocateUser = () => {
    if (!navigator.geolocation) {
      jumpToRegion('india');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = [pos.coords.latitude, pos.coords.longitude];
        flyTo(coords, 6);
        handleInspectCoordinate({
          lat: parseFloat(coords[0].toFixed(2)),
          lng: parseFloat(coords[1].toFixed(2)),
        });
      },
      () => jumpToRegion('india'),
      { timeout: 5000 }
    );
  };

  // Layer Title Banner
  const layerBanners = {
    wind: t('bannerWind'),
    temperature: t('bannerTemp'),
    humidity: t('bannerHumidity'),
    pressure: t('bannerPressure'),
    precipitation: t('bannerPrecipitation'),
    satellite: t('bannerSatellite'),
    radar: t('bannerRadar'),
  };

  // Active satellite date (timeline state, defaulting to yesterday UTC)
  const activeSatFrame = satelliteFrames[currentSatFrameIndex];
  const satelliteDate = activeSatFrame?.dateStr || getYesterdayUTCDate();

  const currentRadarFrame =
    radarFrames.length > 0 && radarFrames[currentRadarFrameIndex]
      ? radarFrames[currentRadarFrameIndex]
      : null;

  const currentRadarTile = currentRadarFrame ? currentRadarFrame.tileUrl : null;
  const currentRadarCoverageTile = currentRadarFrame?.coverageUrl || RADAR_COVERAGE_BASE.url;

  const weatherConfig = WEATHER_TILE_LAYERS[activeLayer];
  const maxMapZoom = CARTO_SATELLITE_BASE.maxZoom;
  const totalMeasureKm = useMemo(() => computePathDistanceKm(measurePoints), [measurePoints]);

  const layerOptions = [
    { id: 'satellite', name: t('satelliteLayer'), icon: FiEye, tag: 'HD' },
    { id: 'radar', name: t('radarLayer'), icon: FiRadio, tag: 'LIVE' },
    { id: 'precipitation', name: t('precipitationLayer'), icon: FiCloudRain },
    { id: 'wind', name: t('windLayer'), icon: FiWind },
    { id: 'temperature', name: t('tempLayer'), icon: FiThermometer },
    { id: 'humidity', name: t('humidityLayer'), icon: FiDroplet },
    { id: 'pressure', name: t('pressureLayer'), icon: FiCompass },
  ];

  // Panel rendered beside MapToolRail when a rail button is active
  const renderToolPanel = () => {
    if (!activeToolPanel) return null;

    const panelCardClass =
      'w-[min(16rem,calc(100vw-5.25rem))] max-h-[calc(100dvh-13.5rem)] overflow-y-auto rounded-3xl p-3.5 text-xs space-y-2.5 ios-glass-surface text-slate-900 dark:text-white';

    const headerTitleKey = {
      settings: 'toolSettings',
      info: 'toolInfo',
      route: 'toolRoute',
      ruler: 'toolRuler',
      locate: 'toolLocate',
      layers: 'toolLayers',
    }[activeToolPanel];

    return (
      <motion.div
        initial={{ opacity: 0, x: 10, scale: 0.96 }}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        exit={{ opacity: 0, x: 10, scale: 0.96 }}
        className={panelCardClass}
      >
        <div className="flex items-center justify-between border-b border-white/40 dark:border-white/15 pb-2">
          <span className="font-bold text-sky-700 dark:text-sky-300">
            {t(headerTitleKey)}
          </span>
          <button
            type="button"
            onClick={() => setActiveToolPanel(null)}
            className="p-1 rounded-full ios-glass-subcard text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/15 transition-all active:scale-90"
            aria-label="Close panel"
          >
            <FiX className="w-3.5 h-3.5" />
          </button>
        </div>

        {activeToolPanel === 'settings' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300/80 block">
                {t('baseImageryLabel')}
              </span>
              <div className="space-y-1">
                {[
                  { id: 'satellite', name: t('satelliteTrueColor') },
                  { id: 'streets', name: t('streetTopoMap') },
                ].map((bm) => (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => setBaseMap(bm.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-xl transition-all duration-200 active:scale-[0.98] ${
                      baseMap === bm.id
                        ? 'bg-sky-500/20 dark:bg-sky-400/25 text-sky-900 dark:text-sky-200 font-bold border border-sky-400/45 shadow-sm'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-white/45 dark:hover:bg-white/10'
                    }`}
                  >
                    {bm.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-white/40 dark:border-white/15 space-y-1">
              <div className="flex justify-between text-[10px] text-slate-600 dark:text-slate-300">
                <span>{t('overlayOpacity')}</span>
                <span className="font-mono font-bold">{Math.round(opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="1.0"
                step="0.05"
                value={opacity}
                onChange={(e) => setOpacity(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-white/50 dark:bg-white/15 rounded-full appearance-none cursor-pointer accent-sky-500"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/40 dark:border-white/15 text-[11px]">
              <span>{t('bordersLabels')}</span>
              <GlassSwitch
                checked={bordersVisible}
                onChange={setBordersVisible}
                ariaLabel={t('bordersLabels')}
              />
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span>{t('radarCoverage')}</span>
              <GlassSwitch
                checked={radarCoverageVisible}
                onChange={setRadarCoverageVisible}
                ariaLabel={t('radarCoverage')}
              />
            </div>
          </div>
        )}

        {activeToolPanel === 'info' && (
          <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
            <div>
              <strong>{t('baseImageryLabel')}:</strong>{' '}
              <span className="text-sky-600 dark:text-sky-300 font-semibold">
                {baseMap === 'streets' ? t('streetTopoMap') : t('satelliteTrueColor')}
              </span>
            </div>
            <div>
              <strong>{t('satelliteDateLabel')}:</strong>{' '}
              <span className="font-mono text-sky-600 dark:text-sky-300">{satelliteDate}</span>
            </div>
            <div><strong>Sensors:</strong> Google / NASA Bathymetry, NASA VIIRS, RainViewer, GDACS</div>
            <div>
              <strong>Zoom Range:</strong> {CARTO_SATELLITE_BASE.minZoom}–{maxMapZoom} ({t('zoomLevelLabel')}: {displayZoom})
            </div>
            <div><strong>Borders:</strong> Esri World Boundaries &amp; Places</div>
          </div>
        )}

        {activeToolPanel === 'route' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] pb-2 border-b border-white/40 dark:border-white/15">
              <span>{t('stormTracker')}</span>
              <GlassSwitch
                checked={stormVisible}
                onChange={setStormVisible}
                ariaLabel={t('stormTracker')}
              />
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('activeStormsHeading')}
            </div>
            {activeStorms.length > 0 ? (
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {activeStorms.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      flyTo(st.position, 6);
                      setSelectedStormId(st.id);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-left transition-colors"
                  >
                    <span className="font-bold truncate">{st.name}</span>
                    <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                      {st.windSpeed}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-slate-500 dark:text-slate-400 text-[11px]">{t('noActiveStorms')}</div>
            )}
          </div>
        )}

        {activeToolPanel === 'ruler' && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
              <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse" />
              <span>{t('measureActive')}</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {t('measureInstruction')}
            </p>
            <div className="p-2.5 rounded-2xl ios-glass-subcard space-y-1">
              <span className="text-[10px] text-slate-600 dark:text-slate-300/80 block">
                {t('totalDistance')}
              </span>
              <div className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                {totalMeasureKm.toFixed(1)} km{' '}
                <span className="text-[11px] text-slate-600 dark:text-slate-300/80">
                  ({(totalMeasureKm * 0.539957).toFixed(1)} nm)
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMeasurePoints([])}
              disabled={measurePoints.length === 0}
              className="w-full py-1.5 rounded-xl ios-glass-subcard hover:bg-white/60 dark:hover:bg-white/15 text-[11px] font-semibold disabled:opacity-40 transition-all duration-200 active:scale-95"
            >
              {t('clearMeasure')}
            </button>
          </div>
        )}

        {activeToolPanel === 'locate' && (
          <div className="space-y-2">
            {/* Location search input inside Locate panel */}
            <div className="relative">
              <FiSearch className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchDropdown(true);
                }}
                placeholder={t('searchLocationPlaceholder')}
                className="w-full pl-8 pr-2.5 py-1.5 rounded-xl ios-glass-subcard text-xs placeholder-slate-500 dark:placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
              />
            </div>

            {searchQuery.trim().length >= 2 && (
              <div className="max-h-32 overflow-y-auto rounded-2xl ios-glass-subcard p-1 space-y-0.5">
                {isSearching ? (
                  <div className="px-2 py-1.5 text-[11px] text-slate-400">{t('searchingLocation')}</div>
                ) : searchResults.length > 0 ? (
                  searchResults.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => handleSelectSearchedLocation(loc)}
                      className="w-full text-left px-2 py-1 rounded-lg hover:bg-sky-500/15 text-[11px] transition-colors"
                    >
                      <div className="font-semibold truncate">{loc.name}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {[loc.admin1, loc.country].filter(Boolean).join(', ')}
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="px-2 py-1.5 text-[11px] text-slate-400">{t('noLocationResults')}</div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleLocateUser}
              className="w-full text-left px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 font-semibold transition-colors"
            >
              {t('centerMyLocation')}
            </button>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 pt-1">
              {t('oceanRegionsHeading')}
            </div>
            {[
              { id: 'india', label: t('resetIndiaView') },
              { id: 'bayofbengal', label: t('bayOfBengal') },
              { id: 'arabiansea', label: t('arabianSea') },
              { id: 'pacific', label: t('pacificOcean') },
              { id: 'atlantic', label: t('atlanticOcean') },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => jumpToRegion(r.id)}
                className="w-full text-left px-2.5 py-1 rounded-xl text-slate-800 dark:text-slate-200 hover:bg-white/50 dark:hover:bg-white/10 transition-all duration-200 active:scale-[0.98]"
              >
                {r.label}
              </button>
            ))}
            <div className="flex items-center gap-1.5 pt-1.5 border-t border-white/40 dark:border-white/15">
              <button
                type="button"
                onClick={() => flyTo(flyTarget.center, Math.min(displayZoom + 1, maxMapZoom))}
                className="flex-1 py-1 rounded-xl ios-glass-subcard hover:bg-white/60 dark:hover:bg-white/15 font-bold transition-all active:scale-95"
              >
                +
              </button>
              <span className="px-2.5 py-1 rounded-xl ios-glass-subcard font-mono text-[11px] font-bold">
                {displayZoom}
              </span>
              <button
                type="button"
                onClick={() => flyTo(flyTarget.center, Math.max(displayZoom - 1, CARTO_SATELLITE_BASE.minZoom))}
                className="flex-1 py-1 rounded-xl ios-glass-subcard hover:bg-white/60 dark:hover:bg-white/15 font-bold transition-all active:scale-95"
              >
                -
              </button>
            </div>
          </div>
        )}

        {activeToolPanel === 'layers' && (
          <div className="space-y-1.5">
            <div className="space-y-0.5 max-h-56 overflow-y-auto">
              {layerOptions.map((opt) => {
                const Icon = opt.icon;
                const isSel = activeLayer === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setActiveLayer(opt.id);
                      if (opt.id === 'satellite') {
                        setBaseMap('satellite');
                      }
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl transition-all duration-200 active:scale-[0.98] ${
                      isSel
                        ? 'bg-sky-500/20 dark:bg-sky-400/25 text-sky-900 dark:text-sky-200 font-bold border border-sky-400/45 shadow-sm'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-white/45 dark:hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5" />
                      <span>{opt.name}</span>
                    </div>
                    {opt.tag && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-400/30">
                        {opt.tag}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="pt-2 border-t border-white/40 dark:border-white/15 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span>{t('bordersLabels')}</span>
                <GlassSwitch
                  checked={bordersVisible}
                  onChange={setBordersVisible}
                  ariaLabel={t('bordersLabels')}
                />
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span>{t('radarCoverage')}</span>
                <GlassSwitch
                  checked={radarCoverageVisible}
                  onChange={setRadarCoverageVisible}
                  ariaLabel={t('radarCoverage')}
                />
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span>{t('stormTracker')}</span>
                <GlassSwitch
                  checked={stormVisible}
                  onChange={setStormVisible}
                  ariaLabel={t('stormTracker')}
                />
              </div>
            </div>
          </div>
        )}
      </motion.div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex flex-col h-full w-full select-none overflow-hidden bg-black"
    >
      {/* Top Floating Control Bar */}
      <div className="flex items-center justify-between gap-2 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md py-1.5 px-3 sm:px-4 border-b border-slate-200 dark:border-white/10 text-slate-800 dark:text-white shadow-md flex-shrink-0 text-xs z-20 transition-colors overflow-x-auto">
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-sky-500/15 dark:bg-sky-500/20 text-sky-700 dark:text-sky-400 font-bold text-[11px] border border-sky-500/30 whitespace-nowrap">
            <FiRadio className="w-3 h-3 animate-pulse text-sky-600 dark:text-sky-400" />
            <span>{t('realTimeGis')}</span>
          </div>
        </div>

        {/* Quick Region Shortcuts */}
        <div className="flex items-center gap-1 text-xs flex-nowrap sm:flex-wrap flex-shrink-0">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 mr-1 hidden lg:inline whitespace-nowrap">{t('quickJump')}</span>
          {activeStorms.length > 0 && activeStorms.map((st) => (
            <button
              key={st.id}
              onClick={() => {
                flyTo(st.position, 6);
                setSelectedStormId(st.id);
              }}
              className="px-2 py-0.5 rounded-lg bg-purple-500/15 dark:bg-purple-600/40 text-purple-800 dark:text-purple-200 border border-purple-400/50 hover:bg-purple-500/25 dark:hover:bg-purple-600/60 font-bold transition-colors flex items-center gap-1 text-[10px] shadow-sm cursor-pointer whitespace-nowrap"
              title={`Jump to ${st.name} in ${st.basin?.name || 'Ocean'}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500 dark:bg-purple-300 animate-ping" />
              <span>{st.name}</span>
            </button>
          ))}
          <button
            onClick={() => jumpToRegion('bayofbengal')}
            className="px-2 py-0.5 rounded-lg bg-sky-500/15 dark:bg-sky-950/70 text-sky-800 dark:text-sky-200 border border-sky-500/40 hover:bg-sky-500/25 dark:hover:bg-sky-900/60 transition-colors text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <span>{t('bayOfBengal')}</span>
          </button>
          <button
            onClick={() => jumpToRegion('india')}
            className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/20 transition-colors text-[10px] font-medium whitespace-nowrap"
          >
            {t('indiaRegion')}
          </button>
          <button
            onClick={() => jumpToRegion('pacific')}
            className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/20 transition-colors text-[10px] font-medium whitespace-nowrap"
          >
            {t('pacificOcean')}
          </button>
          <button
            onClick={() => jumpToRegion('atlantic')}
            className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/20 transition-colors text-[10px] font-medium whitespace-nowrap"
          >
            {t('atlanticOcean')}
          </button>
          {stormsLoading && (
            <span className="text-[9px] text-slate-500 flex items-center gap-1 ml-1">
              <span className="w-2.5 h-2.5 border border-purple-400 border-t-transparent rounded-full animate-spin" />
              {language === 'ta' ? 'ஏற்றுகிறது...' : 'Loading...'}
            </span>
          )}
        </div>
      </div>

      {/* Main Interactive Map Canvas */}
      <div className="relative flex-1 w-full h-full overflow-hidden bg-black min-h-[350px]">
        <MapContainer
          center={initialCenter}
          zoom={initialZoom}
          minZoom={CARTO_SATELLITE_BASE.minZoom}
          maxZoom={maxMapZoom}
          worldCopyJump={true}
          maxBounds={[
            [-85.0511, -360],
            [85.0511, 360],
          ]}
          maxBoundsViscosity={1.0}
          scrollWheelZoom={true}
          zoomControl={false}
          attributionControl={false}
          className="w-full h-full"
        >
          <MapController flyTarget={flyTarget} onZoomSync={setDisplayZoom} />
          <MapClickHandler
            measureMode={activeToolPanel === 'ruler'}
            onAddMeasurePoint={(pt) => setMeasurePoints((prev) => [...prev, pt])}
            onInspectCoordinate={handleInspectCoordinate}
            showHoverWeather={activeLayer === 'precipitation' || activeLayer === 'wind'}
            onHoverCoordinate={handleHoverCoordinate}
          />

          {/* BASE MAP 1: Google Satellite (CARTO 3D Bathymetry Satellite View - Default) */}
          {baseMap === 'satellite' && (
            <TileLayer
              key="carto-google-satellite-base"
              url={CARTO_SATELLITE_BASE.url}
              subdomains={CARTO_SATELLITE_BASE.subdomains}
              attribution={CARTO_SATELLITE_BASE.attribution}
              minZoom={CARTO_SATELLITE_BASE.minZoom}
              maxNativeZoom={CARTO_SATELLITE_BASE.maxNativeZoom}
              maxZoom={CARTO_SATELLITE_BASE.maxZoom}
              zIndex={100}
              className="zoom-earth-sat-base"
            />
          )}

          {/* BASE MAP 2: ESRI Street & Topo */}
          {baseMap === 'streets' && (
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
              attribution="&copy; Esri &mdash; World Street Map"
              maxNativeZoom={16}
              maxZoom={18}
              zIndex={100}
            />
          )}

          {/* REAL-TIME OVERLAY: RainViewer Radar Coverage Mask (circular radar station footprints) */}
          {activeLayer === 'radar' && radarCoverageVisible && currentRadarCoverageTile && (
            <TileLayer
              key="radar-coverage-mask-stable"
              url={currentRadarCoverageTile}
              opacity={0.44}
              minZoom={RADAR_COVERAGE_BASE.minZoom}
              maxNativeZoom={RADAR_COVERAGE_BASE.maxNativeZoom}
              maxZoom={RADAR_COVERAGE_BASE.maxZoom}
              zIndex={260}
              className="zoom-earth-radar-coverage"
            />
          )}

          {/* REAL-TIME OVERLAY: Live Doppler Radar */}
          {activeLayer === 'radar' && currentRadarTile && (
            <TileLayer
              key="radar-live-tile-stable"
              url={currentRadarTile}
              opacity={opacity}
              minZoom={2}
              maxNativeZoom={currentRadarFrame?.isFallback ? 18 : 7}
              maxZoom={18}
              zIndex={300}
              className="zoom-earth-radar-echo"
            />
          )}

          {/* ANIMATED 48H FORECAST OVERLAY: Global Precipitation & Cloud Deck */}
          {activeLayer === 'precipitation' && (
            <PrecipitationForecastLayer
              gridData={precipGridData}
              hourIndex={currentPrecipHour}
              opacity={opacity}
              zIndex={295}
            />
          )}

          {/* ANIMATED 48H WIND FORECAST OVERLAY: Speed/Gusts Heatmap + Flowing Particles */}
          {activeLayer === 'wind' && (
            <WindForecastLayer
              gridData={windGridData}
              hourIndex={currentPrecipHour}
              useGusts={windSubMode === 'gusts'}
              opacity={opacity}
              zIndex={294}
            />
          )}

          {/* REAL-TIME OVERLAY: Temperature / SST */}
          {activeLayer === 'temperature' && weatherConfig?.url && (
            <TileLayer
              url={weatherConfig.url}
              opacity={opacity}
              zIndex={300}
            />
          )}

          {/* REAL-TIME OVERLAY: Relative Humidity Raster */}
          {activeLayer === 'humidity' && weatherConfig?.url && (
            <Pane name="humidity-smooth-pane" style={{ zIndex: 320 }}>
              <TileLayer
                key="layer-humidity-airs"
                url={weatherConfig.url}
                opacity={opacity * 0.78}
                maxNativeZoom={weatherConfig.maxNativeZoom || 6}
                maxZoom={18}
                className="humidity-tile-smooth"
              />
            </Pane>
          )}

          {/* REAL-TIME OVERLAY: Sea Level Pressure */}
          {activeLayer === 'pressure' && weatherConfig?.url && (
            <TileLayer
              url={weatherConfig.url}
              opacity={opacity}
              zIndex={300}
            />
          )}

          {/* BORDERS & LABELS OVERLAY: Below storm tracks (400) & markers (600), above satellite & weather overlays */}
          {bordersVisible && (
            <Pane name="borders-labels-pane" style={{ zIndex: 360, pointerEvents: 'none' }}>
              <TileLayer
                key="sat-boundaries-places-stable"
                url={BORDERS_LABELS_OVERLAY.url}
                maxNativeZoom={BORDERS_LABELS_OVERLAY.maxNativeZoom}
                maxZoom={BORDERS_LABELS_OVERLAY.maxZoom}
                opacity={0.92}
                className="zoom-earth-sat-labels"
              />
            </Pane>
          )}

          {/* DISTANCE RULER POLYLINE */}
          {measurePoints.length > 0 && (
            <>
              {measurePoints.length > 1 && (
                <Polyline
                  positions={measurePoints}
                  pathOptions={{ color: '#38BDF8', weight: 2.5, dashArray: '6 4' }}
                />
              )}
              {measurePoints.map((pt, idx) => (
                <CircleMarker
                  key={`measure-pt-${idx}`}
                  center={pt}
                  radius={4}
                  pathOptions={{ color: '#FFFFFF', fillColor: '#38BDF8', fillOpacity: 1, weight: 2 }}
                />
              ))}
            </>
          )}

          {/* ACTIVE CYCLONE / DISTURBANCE TRACKERS */}
          {stormVisible &&
            activeStorms.map((storm) => (
              <ZoomEarthStormMarker
                key={storm.id}
                storm={storm}
                isSelected={selectedStormId === storm.id}
                onSelect={(st) => {
                  setSelectedStormId((prev) => (prev === st.id ? null : st.id));
                  flyTo(st.position, 6);
                }}
              />
            ))}
        </MapContainer>

        {/* Top Center Layer Headline Glass Banner */}
        {layerBanners[activeLayer] && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[999] pointer-events-none hidden sm:block">
            <div className="px-4 py-1.5 rounded-full ios-glass-pill text-slate-900 dark:text-white font-bold text-xs tracking-wide flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse shadow-[0_0_8px_rgba(14,165,233,0.75)]" />
              <span>{layerBanners[activeLayer]}</span>
            </div>
          </div>
        )}

        {/* Click Weather Inspector Glass Card */}
        <AnimatePresence>
          {inspectedLocation && (
            <motion.div
              initial={{ opacity: 0, x: 20, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 20, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className={`absolute top-14 left-3 right-14 sm:left-auto sm:top-4 sm:w-64 max-h-[calc(100dvh-13.5rem)] overflow-y-auto z-[999] ios-glass-surface rounded-3xl p-3.5 text-slate-900 dark:text-white space-y-2.5 select-none ${
                activeToolPanel ? 'hidden md:block md:right-[336px]' : 'sm:right-16'
              }`}
            >
              <div className="flex items-center justify-between border-b border-white/40 dark:border-white/15 pb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300">
                  <FiMapPin className="w-3.5 h-3.5" />
                  <span>
                    {inspectedLocation.lat}° N, {inspectedLocation.lng}° E
                  </span>
                </div>
                <button
                  onClick={() => setInspectedLocation(null)}
                  className="p-1 rounded-full ios-glass-subcard hover:bg-white/60 dark:hover:bg-white/15 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-all active:scale-90"
                >
                  <FiX className="w-3.5 h-3.5" />
                </button>
              </div>

              {inspectedLocation.loading ? (
                <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                  <span>{language === 'ta' ? 'நேரலை செயற்கைக்கோள் தரவு பெறப்படுகிறது...' : 'Querying live satellite telemetry...'}</span>
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 rounded-2xl ios-glass-subcard">
                      <span className="text-[10px] text-slate-600 dark:text-slate-300/80 block">{t('tempLayer')}</span>
                      <strong className="text-sm font-bold font-mono text-amber-600 dark:text-amber-300">
                        {inspectedLocation.temperature} °C
                      </strong>
                    </div>
                    <div className="p-2 rounded-2xl ios-glass-subcard">
                      <span className="text-[10px] text-slate-600 dark:text-slate-300/80 block">{t('pressureLayer')}</span>
                      <strong className="text-sm font-bold font-mono text-sky-700 dark:text-sky-300">
                        {inspectedLocation.pressure} hPa
                      </strong>
                    </div>
                    <div className="p-2 rounded-2xl ios-glass-subcard">
                      <span className="text-[10px] text-slate-600 dark:text-slate-300/80 block">{t('windVelocity')}</span>
                      <strong className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-300">
                        {inspectedLocation.windSpeed} km/h
                      </strong>
                    </div>
                    <div className="p-2 rounded-2xl ios-glass-subcard">
                      <span className="text-[10px] text-slate-600 dark:text-slate-300/80 block">{t('humidityLayer')}</span>
                      <strong className="text-sm font-bold font-mono text-teal-700 dark:text-teal-300">
                        {inspectedLocation.humidity} %
                      </strong>
                    </div>
                  </div>

                  {inspectedLocation.waveHeight !== null && (
                    <div className="p-2 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-between">
                      <span className="text-[11px] text-sky-800 dark:text-sky-200">{t('significantWaveSwell')}</span>
                      <strong className="font-mono text-xs text-sky-900 dark:text-sky-100">
                        {inspectedLocation.waveHeight} m
                      </strong>
                    </div>
                  )}

                  <div className="pt-1 text-[10px] text-slate-600 dark:text-slate-300 flex items-center justify-end border-t border-white/40 dark:border-white/15">
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.7)]" />
                      {t('liveStatusText')}
                    </span>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top Left Mode Selector Glass Pill */}
        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-[1000] select-none">
          <div className="relative">
            {(() => {
              const activeOpt = layerOptions.find((l) => l.id === activeLayer) || layerOptions[0];
              const ActiveLayerIcon = activeOpt?.icon || FiEye;
              return (
                <button
                  onClick={() => setIsLayerDropdownOpen((prev) => !prev)}
                  className="flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full ios-glass-pill text-slate-900 dark:text-white text-xs font-bold hover:brightness-105 active:scale-95"
                >
                  <span className="w-6 h-6 rounded-full flex items-center justify-center ios-glass-subcard text-sky-700 dark:text-sky-300 shadow-inner">
                    <ActiveLayerIcon className="w-3.5 h-3.5" />
                  </span>
                  <span>{activeOpt?.name || t('satelliteLayer')}</span>
                  <FiChevronDown className={`w-3 h-3 text-slate-600 dark:text-slate-300 transition-transform duration-300 ${isLayerDropdownOpen ? 'rotate-180' : ''}`} />
                </button>
              );
            })()}

            <AnimatePresence>
              {isLayerDropdownOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className="absolute top-full left-0 mt-2 w-52 ios-glass-surface rounded-2xl p-1.5 z-[1010] text-xs text-slate-900 dark:text-white space-y-0.5"
                >
                  {layerOptions.map((opt) => {
                    const Icon = opt.icon;
                    const isSel = activeLayer === opt.id;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => {
                          setActiveLayer(opt.id);
                          if (opt.id === 'satellite') {
                            setBaseMap('satellite');
                          }
                          setIsLayerDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2 py-1.5 rounded-xl transition-all duration-200 active:scale-[0.98] ${
                          isSel
                            ? 'bg-sky-500/20 dark:bg-sky-400/25 text-sky-900 dark:text-sky-200 font-bold border border-sky-400/45 shadow-sm'
                            : 'text-slate-800 dark:text-slate-200 hover:bg-white/45 dark:hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center ios-glass-subcard ${isSel ? 'text-sky-700 dark:text-sky-300' : 'text-slate-600 dark:text-slate-300'}`}>
                            <Icon className="w-3.5 h-3.5" />
                          </span>
                          <span>{opt.name}</span>
                        </div>
                        {opt.tag && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-400/30">
                            {opt.tag}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Right-Side Tool Rail (Settings, Info, Route, Ruler, LocateFixed, Layers) */}
        <MapToolRail
          activePanel={activeToolPanel}
          onTogglePanel={handleToggleRailPanel}
          measureActive={activeToolPanel === 'ruler'}
          panelContent={renderToolPanel()}
        />

        {/* Cursor-Tracking Forecast Pill (Precipitation Forecast Mode) */}
        {activeLayer === 'precipitation' && hoverForecast && (
          <div
            className="absolute z-[1010] pointer-events-none select-none"
            style={{
              left: `${hoverForecast.x}px`,
              top: `${hoverForecast.y}px`,
              transform: `translate(${
                hoverForecast.x > (typeof window !== 'undefined' ? window.innerWidth - 230 : 900)
                  ? '-108%'
                  : '14px'
              }, ${hoverForecast.y < 64 ? '18px' : '-44px'})`,
            }}
          >
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full ios-glass-pill text-slate-900 dark:text-white text-xs font-medium whitespace-nowrap">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  hoverForecast.conditionKey === 'condHeavyRain'
                    ? 'bg-red-500'
                    : hoverForecast.conditionKey === 'condModerateRain'
                    ? 'bg-blue-600'
                    : hoverForecast.conditionKey === 'condLightRain'
                    ? 'bg-sky-400'
                    : hoverForecast.conditionKey === 'condSnow'
                    ? 'bg-cyan-100 ring-1 ring-sky-300'
                    : hoverForecast.conditionKey === 'condCloudy' ||
                      hoverForecast.conditionKey === 'condPartlyCloudy'
                    ? 'bg-slate-300 dark:bg-slate-400'
                    : 'bg-amber-400'
                }`}
              />
              <span>{t(hoverForecast.conditionKey)}</span>
              {(hoverForecast.precipitation >= 0.1 || hoverForecast.snowfall >= 0.05) && (
                <span className="font-mono font-semibold text-sky-600 dark:text-sky-300">
                  {hoverForecast.conditionKey === 'condSnow'
                    ? `${hoverForecast.snowfall.toFixed(1)} cm/h`
                    : `${hoverForecast.precipitation.toFixed(1)} mm/h`}
                </span>
              )}
              {precipitationFrames[currentPrecipFrameIndex]?.isForecast && (
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  ({t('forecastLabel')})
                </span>
              )}
            </div>
          </div>
        )}

        {/* Cursor-Tracking Wind Pill (Wind Forecast Mode) */}
        {activeLayer === 'wind' && hoverWind && (
          <div
            className="absolute z-[1010] pointer-events-none select-none"
            style={{
              left: `${hoverWind.x}px`,
              top: `${hoverWind.y}px`,
              transform: `translate(${
                hoverWind.x > (typeof window !== 'undefined' ? window.innerWidth - 180 : 900)
                  ? '-108%'
                  : '14px'
              }, ${hoverWind.y < 64 ? '18px' : '-44px'})`,
            }}
          >
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full ios-glass-pill text-slate-900 dark:text-white text-xs font-semibold whitespace-nowrap">
              <span className="font-mono font-bold">{Math.round(hoverWind.speed)} km/h</span>
              <span
                className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-sky-500/20 text-sky-700 dark:text-sky-300"
                style={{ transform: `rotate(${Math.round(hoverWind.flowTowardDeg || 0)}deg)` }}
                aria-hidden="true"
              >
                ↑
              </span>
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                {hoverWind.cardinal}
              </span>
            </div>
          </div>
        )}

        {/* BOTTOM LEFT DOCK: Collapsible Legend (above timeline on mobile/tablet to prevent overlap) */}
        <div className="absolute bottom-[4.5rem] left-3 lg:bottom-3 lg:left-4 z-[1000] pointer-events-none">
          <div className="pointer-events-auto">
            <ZoomEarthLegend activeLayer={activeLayer} />
          </div>
        </div>

        {/* BOTTOM RIGHT MODEL & WIND MODE SWITCHERS (Precipitation & Wind Forecast Views) */}
        {(activeLayer === 'precipitation' || activeLayer === 'wind') && (
          <div className="absolute bottom-[4.5rem] right-3 lg:bottom-9 lg:right-4 z-[1000] flex items-center gap-1.5 flex-wrap justify-end">
            {activeLayer === 'wind' && (
              <div className="flex items-center gap-0.5 p-0.5 rounded-full ios-glass-pill text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setWindSubMode('speed')}
                  className={`px-2.5 py-1 rounded-full transition-all duration-200 cursor-pointer active:scale-95 ${
                    windSubMode === 'speed'
                      ? 'bg-gradient-to-b from-sky-400 to-sky-500 text-white shadow-[0_2px_10px_rgba(14,165,233,0.45),inset_0_1px_0_rgba(255,255,255,0.45)]'
                      : 'text-slate-800 dark:text-slate-200 hover:bg-white/40 dark:hover:bg-white/10'
                  }`}
                >
                  Wind Speed
                </button>
                <button
                  type="button"
                  onClick={() => setWindSubMode('gusts')}
                  className={`px-2.5 py-1 rounded-full transition-all duration-200 cursor-pointer active:scale-95 ${
                    windSubMode === 'gusts'
                      ? 'bg-gradient-to-b from-sky-400 to-sky-500 text-white shadow-[0_2px_10px_rgba(14,165,233,0.45),inset_0_1px_0_rgba(255,255,255,0.45)]'
                      : 'text-slate-800 dark:text-slate-200 hover:bg-white/40 dark:hover:bg-white/10'
                  }`}
                >
                  Wind Gusts
                </button>
              </div>
            )}

            <div className="flex items-center gap-0.5 p-0.5 rounded-full ios-glass-pill text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setPrecipModel('icon_global')}
                className={`px-2.5 py-1 rounded-full transition-all duration-200 cursor-pointer active:scale-95 ${
                  precipModel === 'icon_global'
                    ? 'bg-gradient-to-b from-sky-400 to-sky-500 text-white shadow-[0_2px_10px_rgba(14,165,233,0.45),inset_0_1px_0_rgba(255,255,255,0.45)]'
                    : 'text-slate-800 dark:text-slate-200 hover:bg-white/40 dark:hover:bg-white/10'
                }`}
              >
                ICON 13 km
              </button>
              <button
                type="button"
                onClick={() => setPrecipModel('gfs_global')}
                className={`px-2.5 py-1 rounded-full transition-all duration-200 cursor-pointer active:scale-95 ${
                  precipModel === 'gfs_global'
                    ? 'bg-gradient-to-b from-sky-400 to-sky-500 text-white shadow-[0_2px_10px_rgba(14,165,233,0.45),inset_0_1px_0_rgba(255,255,255,0.45)]'
                    : 'text-slate-800 dark:text-slate-200 hover:bg-white/40 dark:hover:bg-white/10'
                }`}
              >
                GFS 22 km
              </button>
            </div>
          </div>
        )}

        {/* Bottom Center Zoom Earth Timeline Controller */}
        <div className="absolute bottom-2.5 sm:bottom-4 left-1/2 -translate-x-1/2 max-w-[calc(100vw-1rem)] z-[1000] pointer-events-none">
          <ZoomEarthTimeline
            frames={
              activeLayer === 'satellite'
                ? satelliteFrames
                : activeLayer === 'precipitation' || activeLayer === 'wind'
                ? precipitationFrames
                : radarFrames
            }
            currentFrameIndex={
              activeLayer === 'satellite'
                ? currentSatFrameIndex
                : activeLayer === 'precipitation' || activeLayer === 'wind'
                ? currentPrecipFrameIndex
                : currentRadarFrameIndex
            }
            onSelectFrame={(idx) => {
              if (activeLayer === 'satellite') setCurrentSatFrameIndex(idx);
              else if (activeLayer === 'precipitation' || activeLayer === 'wind') setCurrentPrecipFrameIndex(idx);
              else setCurrentRadarFrameIndex(idx);
            }}
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            activeLayer={activeLayer}
          />
        </div>

        {/* Bottom Right Scale Indicator Bar */}
        <div className="absolute bottom-2.5 right-4 z-[990] hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-300 drop-shadow select-none pointer-events-none">
          <div className="w-16 h-1 border-b-2 border-l border-r border-white/80" />
          <span>1,000 km</span>
        </div>
      </div>
    </motion.div>
  );
}
