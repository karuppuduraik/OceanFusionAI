import React from 'react';
import Card from './Card';

const SummaryCard = React.memo(function SummaryCard({
  title,
  value,
  unit = '',
  change = '',
  icon: Icon,
  status = 'normal',
}) {
  const statusColors = {
    normal: 'text-sky-600 dark:text-sky-300 bg-sky-500/15 dark:bg-sky-400/15 border border-sky-400/25',
    warning: 'text-amber-600 dark:text-amber-300 bg-amber-500/15 dark:bg-amber-400/15 border border-amber-400/25',
    danger: 'text-rose-600 dark:text-rose-300 bg-rose-500/15 dark:bg-rose-400/15 border border-rose-400/25',
    success: 'text-emerald-600 dark:text-emerald-300 bg-emerald-500/15 dark:bg-emerald-400/15 border border-emerald-400/25',
    info: 'text-cyan-600 dark:text-cyan-300 bg-cyan-500/15 dark:bg-cyan-400/15 border border-cyan-400/25',
  };

  return (
    <Card className="flex flex-col justify-between p-3.5 sm:p-4 space-y-2.5 overflow-hidden h-full">
      <div className="flex items-start justify-between gap-1.5 min-w-0">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider leading-snug flex-1 min-w-0 break-words line-clamp-2">
          {title}
        </span>
        {Icon && (
          <div className={`p-1.5 sm:p-2 rounded-xl flex-shrink-0 ml-1 backdrop-blur-sm ${statusColors[status] || statusColors.normal}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="min-w-0 w-full">
        <div className="flex items-baseline gap-1 min-w-0 w-full overflow-hidden">
          <span
            title={typeof value === 'string' ? value : undefined}
            className={`font-bold font-heading text-slate-900 dark:text-slate-50 tracking-tight min-w-0 truncate block ${
              String(value).length > 10
                ? 'text-sm sm:text-base'
                : String(value).length > 7
                ? 'text-base sm:text-lg'
                : 'text-lg sm:text-xl xl:text-[22px]'
            }`}
          >
            {value}
          </span>
          {unit && <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex-shrink-0">{unit}</span>}
        </div>

        {change && (
          <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300/90 mt-1 flex items-center gap-1 leading-tight truncate" title={change}>
            <span className="truncate">{change}</span>
          </p>
        )}
      </div>
    </Card>
  );
});

export default SummaryCard;
