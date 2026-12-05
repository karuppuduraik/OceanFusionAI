import React, { useState, useEffect } from 'react';
import { FiPlay, FiPause, FiChevronUp, FiChevronDown } from 'react-icons/fi';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const pad2 = (n) => String(n).padStart(2, '0');

const ZoomEarthTimeline = React.memo(function ZoomEarthTimeline({
  frames = [],
  radarFrames = [], // backward compatibility
  currentFrameIndex = 0,
  onSelectFrame,
  isPlaying = false,
  onTogglePlay,
  activeLayer = 'satellite',
  className = '',
}) {
  const activeFrames = frames.length > 0 ? frames : radarFrames;
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Always display today's live current date & time (ticking every 1s) across all views
  const displayDate = `${now.getDate()} ${MONTHS[now.getMonth()]}`;
  const displayDateStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const displayHours = pad2(now.getHours());
  const displayMinutes = pad2(now.getMinutes());
  const displaySeconds = pad2(now.getSeconds());

  const stepNext = () => {
    if (activeFrames.length === 0) return;
    const nextIdx = currentFrameIndex < activeFrames.length - 1 ? currentFrameIndex + 1 : 0;
    onSelectFrame?.(nextIdx);
  };

  const stepPrev = () => {
    if (activeFrames.length === 0) return;
    const prevIdx = currentFrameIndex > 0 ? currentFrameIndex - 1 : activeFrames.length - 1;
    onSelectFrame?.(prevIdx);
  };

  // Hour jump: advance/retreat multiple frames (3h for precipitation forecast, 1 day for satellite)
  const hourStep = activeLayer === 'satellite' ? 1 : activeLayer === 'precipitation' ? 3 : Math.max(1, Math.round(activeFrames.length / 3));
  const handleHourUp = () => {
    if (activeFrames.length === 0) return;
    const nextIdx = (currentFrameIndex + hourStep) % activeFrames.length;
    onSelectFrame?.(nextIdx);
  };

  const handleHourDown = () => {
    if (activeFrames.length === 0) return;
    const prevIdx = (currentFrameIndex - hourStep + activeFrames.length) % activeFrames.length;
    onSelectFrame?.(prevIdx);
  };

  const handleMinuteUp = () => stepNext();
  const handleMinuteDown = () => stepPrev();

  return (
    <div className={`flex flex-col items-center gap-1 select-none pointer-events-auto ${className}`}>
      {/* Zoom Earth live clock & timeline glass controller */}
      <div className="ios-glass-pill rounded-full px-2.5 sm:px-4 py-1.5 sm:py-2 flex items-center text-slate-900 dark:text-white max-w-full">
        <div className="flex items-center gap-1.5 sm:gap-3.5">
          {/* Play/Pause Glass Button */}
          <button
            onClick={onTogglePlay}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full ios-glass-subcard hover:bg-white/60 dark:hover:bg-white/15 flex items-center justify-center transition-all duration-200 text-slate-900 dark:text-white active:scale-90 flex-shrink-0"
            title={
              isPlaying
                ? 'Pause Loop'
                : `Play Live ${
                    activeLayer === 'satellite'
                      ? 'Satellite'
                      : activeLayer === 'precipitation'
                      ? 'Precipitation Forecast'
                      : 'Radar'
                  } Loop`
            }
          >
            {isPlaying ? (
              <FiPause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <FiPlay className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </button>

          {/* Date Display */}
          <div className="flex flex-col items-start px-0.5 sm:px-1 leading-tight">
            <span className="text-xs sm:text-sm font-semibold tracking-tight whitespace-nowrap">
              {displayDate}
            </span>
            <span className="text-[9px] font-mono text-slate-700/80 dark:text-slate-300/85">
              {displayDateStr}
            </span>
          </div>

          {/* Hours Control with Up & Down Chevrons */}
          <div className="flex flex-col items-center justify-center -space-y-1">
            <button
              onClick={handleHourUp}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-0.5 transition-colors leading-none"
              title="Advance"
            >
              <FiChevronUp className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs sm:text-sm font-bold font-mono tracking-wider select-none leading-none py-0.5">
              {displayHours}
            </span>
            <button
              onClick={handleHourDown}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-0.5 transition-colors leading-none"
              title="Previous"
            >
              <FiChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Separator Colon */}
          <span className="text-xs sm:text-sm font-bold opacity-75 select-none pb-0.5">
            :
          </span>

          {/* Minutes Control with Up & Down Chevrons */}
          <div className="flex flex-col items-center justify-center -space-y-1">
            <button
              onClick={handleMinuteUp}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-0.5 transition-colors leading-none"
              title="Advance 1 Frame"
            >
              <FiChevronUp className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs sm:text-sm font-bold font-mono tracking-wider select-none leading-none py-0.5">
              {displayMinutes}
            </span>
            <button
              onClick={handleMinuteDown}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-0.5 transition-colors leading-none"
              title="Previous 1 Frame"
            >
              <FiChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Seconds Display (1-second real-time tick) */}
          <span className="text-xs sm:text-sm font-bold opacity-75 select-none pb-0.5">
            :
          </span>
          <span className="text-xs sm:text-sm font-bold font-mono tracking-wider select-none w-5 text-center tabular-nums">
            {displaySeconds}
          </span>

          {/* Live Pulse Indicator */}
          <div className="hidden md:flex items-center gap-1.5 pl-2.5 border-l border-white/45 dark:border-white/15 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.7)]" />
            <span>LIVE</span>
          </div>
        </div>
      </div>
    </div>
  );
});

export default ZoomEarthTimeline;
