import React, { useState } from 'react';
import { FiChevronUp, FiChevronDown } from 'react-icons/fi';
import { useLanguage } from '../../context/LanguageContext';

const ZoomEarthLegend = React.memo(function ZoomEarthLegend({ activeLayer, className = '' }) {
  const { language, t } = useLanguage();
  const isTa = language === 'ta';
  const [isCollapsed, setIsCollapsed] = useState(true);

  const legendConfigs = {
    wind: {
      unit: isTa ? 'கி.மீ/ம (km/h)' : 'km/h',
      stops: ['0', '20', '40', '60', '80', '100', '120'],
      gradient: 'linear-gradient(to right, #4c1d95 0%, #0284c7 20%, #2dd4bf 35%, #facc15 55%, #f97316 75%, #ef4444 90%, #831843 100%)',
    },
    temperature: {
      unit: '°C',
      stops: ['-30', '-20', '-10', '0', '10', '20', '30', '40', '50'],
      gradient: 'linear-gradient(to right, #a855f7 0%, #3b82f6 20%, #06b6d4 35%, #84cc16 50%, #eab308 65%, #f97316 80%, #ef4444 95%, #881337 100%)',
    },
    humidity: {
      unit: isTa ? '% ஈரப்பதம்' : '% Humidity',
      stops: ['0%', '25%', '50%', '75%', '100%'],
      gradient: 'linear-gradient(to right, #78350f 0%, #d97706 25%, #fef08a 50%, #2dd4bf 75%, #1e3a8a 100%)',
    },
    pressure: {
      unit: 'hPa',
      stops: ['970', '985', '1000', '1015', '1030', '1045'],
      gradient: 'linear-gradient(to right, #1d4ed8 0%, #0284c7 25%, #67e8f9 45%, #f8fafc 55%, #fdba74 75%, #ef4444 90%, #991b1b 100%)',
    },
    precipitation: {
      unit: isTa ? 'மழை (mm/h)' : 'mm/h',
      stops: isTa ? ['குறைவு', 'மிதம்', 'அதிதீவிரம்', 'பனி'] : ['Light', 'Moderate', 'Heavy', 'Snow'],
      gradient: 'linear-gradient(to right, rgba(125,211,252,0.85) 0%, #2563eb 28%, #9333ea 52%, #ef4444 72%, #fbbf24 86%, #e0f2fe 95%, #ffffff 100%)',
    },
    radar: {
      unit: 'dBZ',
      stops: ['15', '30', '45', '60', '75'],
      gradient: 'linear-gradient(to right, #88d4ff 0%, #2563eb 30%, #a855f7 55%, #f97316 78%, #ef4444 90%, #facc15 100%)',
    },
    satellite: {
      unit: isTa ? 'மேகங்கள்' : 'Clouds',
      stops: isTa ? ['தெளிவு', 'சிதறியது', 'அடர்த்தி', 'புயல்'] : ['Clear', 'Scattered', 'Dense', 'Storm'],
      gradient: 'linear-gradient(to right, #0284c7 0%, #e0f2fe 35%, #ffffff 70%, #94a3b8 100%)',
    },
  };

  const config = legendConfigs[activeLayer] || legendConfigs.satellite;

  return (
    <div className={`ios-glass-pill rounded-2xl text-slate-900 dark:text-white select-none overflow-hidden ${className}`}>
      <button
        type="button"
        onClick={() => setIsCollapsed((prev) => !prev)}
        className="flex items-center justify-between gap-2 w-full px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase text-slate-800 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-300 transition-colors duration-200 active:scale-95"
        aria-expanded={!isCollapsed}
      >
        <span className="font-mono text-sky-700 dark:text-sky-300">
          {isCollapsed ? t('legendLabel') : config.unit}
        </span>
        {isCollapsed ? <FiChevronUp className="w-3.5 h-3.5" /> : <FiChevronDown className="w-3.5 h-3.5" />}
      </button>

      {!isCollapsed && (
        <div className="px-2.5 pb-2.5 pt-0.5">
          {/* Color Gradient Bar */}
          <div
            className="w-32 sm:w-44 h-2 sm:h-2.5 rounded-full shadow-inner border border-white/50 dark:border-white/20"
            style={{ background: config.gradient }}
          />

          {/* Label stops */}
          <div className="w-32 sm:w-44 flex justify-between text-[8px] sm:text-[9px] text-slate-700 dark:text-slate-200 font-semibold mt-1 px-0.5 font-mono">
            {config.stops.map((stop, i) => (
              <span key={i}>{stop}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

export default ZoomEarthLegend;
