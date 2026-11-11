import React from 'react';
import { CalendarFilterState, EventImpact, SupportedCalendarCurrency } from '../../types/calendar';
import { Search, X, Flame, Calendar as CalendarIcon, RotateCcw } from 'lucide-react';
import { useTranslation } from '../../i18n';

interface CalendarFilterBarProps {
  filters: CalendarFilterState;
  onChangeFilters: (updater: (prev: CalendarFilterState) => CalendarFilterState) => void;
  totalEventsCount: number;
  filteredEventsCount: number;
}

const CURRENCIES: { code: SupportedCalendarCurrency; flag: string }[] = [
  { code: 'USD', flag: '🇺🇸' },
  { code: 'EUR', flag: '🇪🇺' },
  { code: 'GBP', flag: '🇬🇧' },
  { code: 'JPY', flag: '🇯🇵' },
  { code: 'AUD', flag: '🇦🇺' },
  { code: 'CAD', flag: '🇨🇦' },
  { code: 'CHF', flag: '🇨🇭' },
  { code: 'NZD', flag: '🇳🇿' },
  { code: 'CNY', flag: '🇨🇳' },
];

export const CalendarFilterBar: React.FC<CalendarFilterBarProps> = ({
  filters,
  onChangeFilters,
  totalEventsCount,
  filteredEventsCount,
}) => {
  const { t, isRTL } = useTranslation();

  const toggleCurrency = (curr: string) => {
    onChangeFilters((prev) => {
      const exists = prev.currencies.includes(curr);
      const newCurrencies = exists
        ? prev.currencies.filter((c) => c !== curr)
        : [...prev.currencies, curr];
      return { ...prev, currencies: newCurrencies };
    });
  };

  const clearCurrencies = () => {
    onChangeFilters((prev) => ({ ...prev, currencies: [] }));
  };

  const toggleImpact = (impact: EventImpact) => {
    onChangeFilters((prev) => {
      const exists = prev.impacts.includes(impact);
      const newImpacts = exists
        ? prev.impacts.filter((i) => i !== impact)
        : [...prev.impacts, impact];
      return { ...prev, impacts: newImpacts };
    });
  };

  const clearImpacts = () => {
    onChangeFilters((prev) => ({ ...prev, impacts: [] }));
  };

  const resetAllFilters = () => {
    onChangeFilters(() => ({
      currencies: [],
      impacts: [],
      datePreset: 'this_week',
      customDate: undefined,
      searchQuery: '',
      highImpactOnly: false,
    }));
  };

  const hasActiveFilters =
    filters.currencies.length > 0 ||
    filters.impacts.length > 0 ||
    filters.datePreset !== 'this_week' ||
    Boolean(filters.searchQuery) ||
    filters.highImpactOnly;

  const impactsList: { id: EventImpact; label: string; badgeClass: string }[] = [
    { id: 'high', label: t('economicCalendar.high'), badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
    { id: 'medium', label: t('economicCalendar.medium'), badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
    { id: 'low', label: t('economicCalendar.low'), badgeClass: 'bg-slate-700/40 text-slate-300 border-slate-600/40' },
    { id: 'holiday', label: t('economicCalendar.holiday'), badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
  ];

  return (
    <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#0F172A]/90 p-4 shadow-xl backdrop-blur-md">
      {/* Top row: Search input + Date Presets + High Impact Toggle */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search className={`absolute top-2.5 ${isRTL ? 'right-3' : 'left-3'} h-4 w-4 text-slate-400`} />
          <input
            type="text"
            value={filters.searchQuery}
            onChange={(e) => onChangeFilters((prev) => ({ ...prev, searchQuery: e.target.value }))}
            placeholder={t('economicCalendar.searchPlaceholder')}
            className={`w-full rounded-xl bg-slate-900 border border-slate-700 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-hidden focus:ring-1 focus:ring-emerald-500 ${
              isRTL ? 'pr-9 pl-8' : 'pl-9 pr-8'
            }`}
          />
          {filters.searchQuery && (
            <button
              type="button"
              onClick={() => onChangeFilters((prev) => ({ ...prev, searchQuery: '' }))}
              className={`absolute top-2.5 ${isRTL ? 'left-2.5' : 'right-2.5'} text-slate-400 hover:text-slate-200 cursor-pointer`}
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Date Preset Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => onChangeFilters((prev) => ({ ...prev, datePreset: 'today' }))}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              filters.datePreset === 'today'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            {t('economicCalendar.today')}
          </button>
          <button
            type="button"
            onClick={() => onChangeFilters((prev) => ({ ...prev, datePreset: 'tomorrow' }))}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              filters.datePreset === 'tomorrow'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            {t('economicCalendar.tomorrow')}
          </button>
          <button
            type="button"
            onClick={() => onChangeFilters((prev) => ({ ...prev, datePreset: 'this_week' }))}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              filters.datePreset === 'this_week'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            {t('economicCalendar.thisWeek')}
          </button>
          <button
            type="button"
            onClick={() => onChangeFilters((prev) => ({ ...prev, datePreset: 'all' }))}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              filters.datePreset === 'all'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            {t('economicCalendar.allDates')}
          </button>

          {/* Custom Date Picker */}
          <div className="relative inline-flex items-center">
            <input
              type="date"
              value={filters.customDate || ''}
              onChange={(e) => {
                const val = e.target.value;
                onChangeFilters((prev) => ({
                  ...prev,
                  datePreset: val ? 'custom' : 'this_week',
                  customDate: val || undefined,
                }));
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                filters.datePreset === 'custom'
                  ? 'bg-emerald-500 text-slate-950 font-bold border-emerald-400'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-600'
              }`}
            />
          </div>
        </div>

        {/* High-Impact Only Quick Switch */}
        <button
          type="button"
          onClick={() => onChangeFilters((prev) => ({ ...prev, highImpactOnly: !prev.highImpactOnly }))}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
            filters.highImpactOnly
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-sm shadow-rose-500/10'
              : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          <Flame className={`h-3.5 w-3.5 ${filters.highImpactOnly ? 'text-rose-400 fill-rose-400' : 'text-slate-500'}`} />
          <span>{t('economicCalendar.highImpactOnly')}</span>
        </button>
      </div>

      {/* Middle row: Currencies pills + Impact Filters */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
        {/* Currencies Bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-400 mr-1">
            {t('economicCalendar.filterCurrencies')}
          </span>
          {CURRENCIES.map((c) => {
            const isSelected = filters.currencies.includes(c.code);
            return (
              <button
                key={c.code}
                type="button"
                onClick={() => toggleCurrency(c.code)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer border ${
                  isSelected
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-xs'
                    : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <span className="text-sm leading-none">{c.flag}</span>
                <span>{c.code}</span>
              </button>
            );
          })}
          {filters.currencies.length > 0 && (
            <button
              type="button"
              onClick={clearCurrencies}
              className="text-[11px] text-slate-500 hover:text-slate-300 ml-1 underline cursor-pointer"
            >
              {t('economicCalendar.allCurrencies')}
            </button>
          )}
        </div>

        {/* Impact Level Filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-400 mr-1">
            {t('economicCalendar.filterImpact')}
          </span>
          {impactsList.map((imp) => {
            const isSelected = filters.impacts.includes(imp.id);
            return (
              <button
                key={imp.id}
                type="button"
                onClick={() => toggleImpact(imp.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border uppercase tracking-wider ${
                  isSelected
                    ? imp.badgeClass
                    : 'bg-slate-900/70 text-slate-500 border-slate-800 hover:bg-slate-800 hover:text-slate-300'
                }`}
              >
                {imp.label}
              </button>
            );
          })}
          {filters.impacts.length > 0 && (
            <button
              type="button"
              onClick={clearImpacts}
              className="text-[11px] text-slate-500 hover:text-slate-300 ml-1 underline cursor-pointer"
            >
              {t('economicCalendar.allImpacts')}
            </button>
          )}
        </div>
      </div>

      {/* Bottom stats & reset indicator */}
      {hasActiveFilters && (
        <div className="flex items-center justify-between pt-2 border-t border-slate-800/40 text-[11px] text-slate-400">
          <div>
            <span>
              {filteredEventsCount} / {totalEventsCount} {t('economicCalendar.eventsCount')}
            </span>
          </div>
          <button
            type="button"
            onClick={resetAllFilters}
            className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer font-medium"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t('economicCalendar.clearFilters')}</span>
          </button>
        </div>
      )}
    </div>
  );
};
