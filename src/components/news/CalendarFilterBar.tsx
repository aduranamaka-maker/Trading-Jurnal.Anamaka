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

const IMPACTS: { id: EventImpact; label: string; color: string; badgeClass: string }[] = [
  { id: 'high', label: 'High', color: 'text-rose-400', badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  { id: 'medium', label: 'Medium', color: 'text-amber-400', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  { id: 'low', label: 'Low', color: 'text-slate-400', badgeClass: 'bg-slate-700/40 text-slate-300 border-slate-600/40' },
  { id: 'holiday', label: 'Holiday', color: 'text-blue-400', badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
];

export const CalendarFilterBar: React.FC<CalendarFilterBarProps> = ({
  filters,
  onChangeFilters,
  totalEventsCount,
  filteredEventsCount,
}) => {
  const { isRTL } = useTranslation();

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
            placeholder="جستجوی رویداد (مثلاً CPI, PPI, Interest Rate, NFP)..."
            className={`w-full rounded-xl bg-slate-900 border border-slate-700 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-hidden focus:ring-1 focus:ring-emerald-500 ${
              isRTL ? 'pr-9 pl-8' : 'pl-9 pr-8'
            }`}
          />
          {filters.searchQuery && (
            <button
              type="button"
              onClick={() => onChangeFilters((prev) => ({ ...prev, searchQuery: '' }))}
              aria-label="Clear search query"
              className={`absolute top-2.5 ${isRTL ? 'left-2.5' : 'right-2.5'} text-slate-400 hover:text-slate-200 cursor-pointer`}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Date Filter Presets */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => onChangeFilters((prev) => ({ ...prev, datePreset: 'today', customDate: undefined }))}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              filters.datePreset === 'today'
                ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            امروز (Today)
          </button>
          <button
            type="button"
            onClick={() => onChangeFilters((prev) => ({ ...prev, datePreset: 'tomorrow', customDate: undefined }))}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              filters.datePreset === 'tomorrow'
                ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            فردا (Tomorrow)
          </button>
          <button
            type="button"
            onClick={() => onChangeFilters((prev) => ({ ...prev, datePreset: 'this_week', customDate: undefined }))}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              filters.datePreset === 'this_week'
                ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            این هفته (This Week)
          </button>
          <button
            type="button"
            onClick={() => onChangeFilters((prev) => ({ ...prev, datePreset: 'all', customDate: undefined }))}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              filters.datePreset === 'all'
                ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            همه روزها (All 7 Days)
          </button>

          {/* Custom Date Picker */}
          <div className="relative flex items-center">
            <input
              type="date"
              value={filters.customDate || ''}
              onChange={(e) =>
                onChangeFilters((prev) => ({
                  ...prev,
                  datePreset: 'custom',
                  customDate: e.target.value || undefined,
                }))
              }
              className={`px-2 py-1 text-xs rounded-lg bg-slate-800 border transition-colors cursor-pointer ${
                filters.datePreset === 'custom'
                  ? 'border-emerald-500 text-emerald-300 font-semibold'
                  : 'border-slate-700 text-slate-400'
              }`}
            />
          </div>
        </div>

        {/* High-Impact Only Quick Toggle */}
        <button
          type="button"
          onClick={() => onChangeFilters((prev) => ({ ...prev, highImpactOnly: !prev.highImpactOnly }))}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
            filters.highImpactOnly
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 shadow-xs'
              : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
          }`}
        >
          <Flame className={`h-4 w-4 ${filters.highImpactOnly ? 'text-rose-400 fill-rose-400' : 'text-slate-400'}`} />
          <span>فقط اخبار مهم (High Impact)</span>
        </button>
      </div>

      {/* Bottom row: Currency pills + Impact pills + Reset & Count */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
        {/* Currencies */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-mono text-slate-400 ml-1">ارزها:</span>
          <button
            type="button"
            onClick={clearCurrencies}
            className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filters.currencies.length === 0
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            همه
          </button>
          {CURRENCIES.map((c) => {
            const isSelected = filters.currencies.includes(c.code);
            return (
              <button
                key={c.code}
                type="button"
                onClick={() => toggleCurrency(c.code)}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer border ${
                  isSelected
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-bold'
                    : 'bg-slate-900/80 text-slate-300 hover:text-white border-slate-800 hover:border-slate-700'
                }`}
              >
                <span>{c.flag}</span>
                <span>{c.code}</span>
              </button>
            );
          })}
        </div>

        {/* Impacts & Reset */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-mono text-slate-400 ml-1">اهمیت:</span>
            {IMPACTS.map((imp) => {
              const isSelected = filters.impacts.includes(imp.id);
              return (
                <button
                  key={imp.id}
                  type="button"
                  onClick={() => toggleImpact(imp.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer border ${
                    isSelected
                      ? imp.badgeClass
                      : 'bg-slate-900/80 text-slate-400 hover:text-slate-200 border-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-1">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        imp.id === 'high'
                          ? 'bg-rose-400'
                          : imp.id === 'medium'
                          ? 'bg-amber-400'
                          : imp.id === 'holiday'
                          ? 'bg-blue-400'
                          : 'bg-slate-400'
                      }`}
                    />
                    <span>{imp.label}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Reset Filters & Results Counter */}
          <div className="flex items-center gap-2 border-r border-slate-800 pr-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                title="پاک کردن فیلترها"
              >
                <RotateCcw className="h-3 w-3" />
                <span>حذف فیلترها</span>
              </button>
            )}
            <span className="text-[11px] font-mono text-slate-400">
              {filteredEventsCount} از {totalEventsCount} رویداد
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
