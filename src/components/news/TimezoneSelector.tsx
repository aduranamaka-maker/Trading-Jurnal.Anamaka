import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Globe2, Search, Check, ChevronDown, Clock, ShieldCheck } from 'lucide-react';
import { TIMEZONE_OPTIONS, TimezoneOption } from '../../utils/timezoneUtils';
import { useTimezone } from '../../contexts/TimezoneContext';
import { useTranslation } from '../../i18n';

interface TimezoneSelectorProps {
  className?: string;
  variant?: 'compact' | 'prominent';
}

export const TimezoneSelector: React.FC<TimezoneSelectorProps> = ({
  className = '',
  variant = 'prominent',
}) => {
  const { timeZone, setTimeZone, currentOption } = useTimezone();
  const { t, isRTL } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'financial' | 'fixed'>('all');

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const getTimezoneLabel = (opt: TimezoneOption) =>
    opt.labelKey ? t(`economicCalendar.tzLabels.${opt.labelKey}`) : opt.label;

  const filteredOptions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return TIMEZONE_OPTIONS.filter((opt) => {
      if (categoryFilter !== 'all' && opt.category !== categoryFilter) return false;
      if (!query) return true;
      const localized = (opt.labelKey ? t(`economicCalendar.tzLabels.${opt.labelKey}`) : opt.label).toLowerCase();
      return (
        opt.id.toLowerCase().includes(query) ||
        opt.label.toLowerCase().includes(query) ||
        localized.includes(query) ||
        opt.offsetLabel.toLowerCase().includes(query)
      );
    });
  }, [search, categoryFilter, t]);

  const handleSelect = async (opt: TimezoneOption) => {
    await setTimeZone(opt.id);
    setIsOpen(false);
    setSearch('');
  };

  return (
    <div className={`relative inline-block ${className}`} ref={containerRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label={t('economicCalendar.selectTimezoneAria')}
        className={`flex items-center gap-2 rounded-xl transition-all cursor-pointer border ${
          variant === 'prominent'
            ? 'px-3.5 py-2 bg-[#181A21] hover:bg-[#20232C] text-[#DFE5EB] border-[#2D313E] shadow-md hover:border-[#EF233C]/50 focus:ring-2 focus:ring-[#EF233C]/30'
            : 'px-2.5 py-1.5 bg-[#181A21] hover:bg-[#20232C] text-[#C8D0DA] border-[#252833] text-xs'
        }`}
      >
        <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25">
          <Globe2 className="h-3.5 w-3.5" />
        </div>
        <div className="flex flex-col text-start min-w-0">
          <span className="text-[10px] text-[#98A1AD] uppercase font-mono tracking-wider flex items-center gap-1">
            <span>{t('settings.timeZone')}</span>
            <span className="text-[9px] px-1 rounded bg-[#20232C] text-[#EF233C] font-semibold">
              {currentOption.offsetLabel}
            </span>
          </span>
          <span className="text-xs font-semibold text-[#DFE5EB] truncate max-w-[170px] sm:max-w-[220px]">
            {getTimezoneLabel(currentOption).split(/[(（]/)[0].trim()}
          </span>
        </div>
        <ChevronDown
          className={`h-4 w-4 text-[#98A1AD] transition-transform duration-200 shrink-0 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div
          className={`absolute top-full mt-2 z-50 w-80 sm:w-96 rounded-2xl border border-[#2D313E] bg-[#181A21] p-3 shadow-2xl animate-in fade-in zoom-in-95 duration-150 ${
            isRTL ? 'left-0' : 'right-0'
          }`}
        >
          {/* Header & Notice */}
          <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-[#252833] text-xs">
            <div className="flex items-center gap-1.5 text-[#DFE5EB] font-semibold">
              <Clock className="h-3.5 w-3.5 text-[#EF233C]" />
              <span>{t('economicCalendar.globalTimezone')}</span>
            </div>
            <span className="text-[10px] text-[#EF233C] bg-[#EF233C]/10 border border-[#EF233C]/25 px-2 py-0.5 rounded-full flex items-center gap-1">
              <ShieldCheck className="h-3 w-3" />
              <span>{t('economicCalendar.liveGlobal')}</span>
            </span>
          </div>

          {/* Search Input */}
          <div className="relative mb-2.5">
            <Search className={`absolute top-2.5 ${isRTL ? 'right-3' : 'left-3'} h-4 w-4 text-[#98A1AD]`} />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('economicCalendar.timezoneSearchPlaceholder')}
              className={`w-full rounded-xl bg-[#0D0E12] border border-[#2D313E] py-2 text-xs text-[#DFE5EB] placeholder:text-[#6C7482] focus:border-[#EF233C] focus:outline-hidden focus:ring-1 focus:ring-[#EF233C] ${
                isRTL ? 'pr-9 pl-3' : 'pl-9 pr-3'
              }`}
            />
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1 mb-2 p-1 rounded-xl bg-[#0D0E12] border border-[#252833] text-[11px]">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`flex-1 py-1 rounded-lg text-center font-medium transition-colors cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-[#EF233C]/15 text-[#EF233C] font-semibold'
                  : 'text-[#98A1AD] hover:text-[#DFE5EB]'
              }`}
            >
              {t('economicCalendar.allTimezones')}
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter('financial')}
              className={`flex-1 py-1 rounded-lg text-center font-medium transition-colors cursor-pointer ${
                categoryFilter === 'financial'
                  ? 'bg-[#EF233C]/15 text-[#EF233C] font-semibold'
                  : 'text-[#98A1AD] hover:text-[#DFE5EB]'
              }`}
            >
              {t('economicCalendar.financialCenters')}
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter('fixed')}
              className={`flex-1 py-1 rounded-lg text-center font-medium transition-colors cursor-pointer ${
                categoryFilter === 'fixed'
                  ? 'bg-[#EF233C]/15 text-[#EF233C] font-semibold'
                  : 'text-[#98A1AD] hover:text-[#DFE5EB]'
              }`}
            >
              {t('economicCalendar.utcOffsets')}
            </button>
          </div>

          {/* Timezone List */}
          <div className="max-h-64 overflow-y-auto space-y-1 pe-1 custom-scrollbar">
            {filteredOptions.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#98A1AD]">
                {t('economicCalendar.noTimezoneFound')}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = timeZone === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelect(opt)}
                    className={`flex w-full items-center justify-between p-2 rounded-xl text-xs transition-colors cursor-pointer text-start ${
                      isSelected
                        ? 'bg-[#EF233C]/15 border border-[#EF233C]/35 text-[#EF233C] font-semibold'
                        : 'hover:bg-[#20232C] text-[#C8D0DA] hover:text-[#DFE5EB] border border-transparent'
                    }`}
                  >
                    <div className="flex flex-col min-w-0 pe-2">
                      <span className="truncate leading-tight text-[#DFE5EB]">
                        {getTimezoneLabel(opt)}
                      </span>
                      <span className="text-[10px] text-[#98A1AD] font-mono flex items-center gap-1 mt-0.5">
                        <span className="text-[#EF233C] font-semibold">{opt.offsetLabel}</span>
                        {opt.isIana && (
                          <span className="text-[9px] px-1 rounded bg-[#20232C] text-[#98A1AD]">
                            {t('economicCalendar.autoDst')}
                          </span>
                        )}
                      </span>
                    </div>
                    {isSelected && (
                      <Check className="h-4 w-4 text-[#EF233C] shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Footer explanation */}
          <div className="mt-2.5 pt-2 border-t border-[#252833] text-[10px] text-[#98A1AD] leading-tight">
            💡 {t('economicCalendar.timezoneHint')}
          </div>
        </div>
      )}
    </div>
  );
};
