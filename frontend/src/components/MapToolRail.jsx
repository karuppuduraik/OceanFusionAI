import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { Settings, Info, Route, Ruler, LocateFixed, Layers } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

const MapToolRail = React.memo(function MapToolRail({
  activePanel = null,
  onTogglePanel,
  measureActive = false,
  panelContent = null,
}) {
  const { t } = useLanguage();

  const tools = [
    { id: 'settings', labelKey: 'toolSettings', icon: Settings },
    { id: 'info', labelKey: 'toolInfo', icon: Info },
    { id: 'route', labelKey: 'toolRoute', icon: Route },
    { id: 'ruler', labelKey: 'toolRuler', icon: Ruler },
    { id: 'locate', labelKey: 'toolLocate', icon: LocateFixed },
    { id: 'layers', labelKey: 'toolLayers', icon: Layers },
  ];

  return (
    <div className="absolute right-3 sm:right-4 top-3 sm:top-4 z-[1000] flex flex-row-reverse items-start gap-2 sm:gap-2.5 select-none pointer-events-none">
      {/* Fixed-width vertical right-side button rail */}
      <div
        className="w-9 flex flex-col items-center gap-2 pointer-events-auto flex-shrink-0"
        role="toolbar"
        aria-label={t('toolLayers')}
      >
        {tools.map((tool) => {
          const Icon = tool.icon;
          const label = t(tool.labelKey);
          const isOpen = activePanel === tool.id;
          const isHighlighted = isOpen || (tool.id === 'ruler' && measureActive);

          return (
            <div key={tool.id} className="relative group w-9 h-9 flex items-center justify-center">
              {/* Out-of-flow hover/focus glass tooltip so buttons never zig-zag */}
              <span
                className="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-3 px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-200 ios-glass-pill text-slate-900 dark:text-slate-100"
              >
                {label}
              </span>

              <button
                type="button"
                onClick={() => onTogglePanel?.(tool.id)}
                title={label}
                aria-label={label}
                aria-pressed={isOpen}
                className={`relative w-9 h-9 rounded-full flex items-center justify-center ios-glass-btn ${
                  isHighlighted ? 'ios-glass-btn-active ring-2 ring-sky-300/70' : ''
                }`}
              >
                <Icon className="w-4 h-4 drop-shadow-sm" strokeWidth={1.85} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Matching toggled panel with smooth enter & exit */}
      <AnimatePresence mode="wait">
        {panelContent}
      </AnimatePresence>
    </div>
  );
});

export default MapToolRail;

