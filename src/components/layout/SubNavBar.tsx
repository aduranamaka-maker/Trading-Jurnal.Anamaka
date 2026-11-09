import React from 'react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  BookMarked,
  BarChart3,
  Calendar,
  Cable,
  ArrowRight,
  ArrowLeft,
  Settings as SettingsIcon,
  Newspaper,
  Video,
  MessageSquare,
  GraduationCap,
} from 'lucide-react';
import { MainSection } from './BottomNav';
import { useTranslation } from '../../i18n';

export type JournalSubPage =
  | 'overview'
  | 'trades'
  | 'journals'
  | 'analytics'
  | 'calendar'
  | 'connections';

interface SubNavBarProps {
  activeSection: MainSection;
  journalSubPage: JournalSubPage;
  onSelectJournalSubPage: (subPage: JournalSubPage) => void;
  isInspectingTrade?: boolean;
  onBackFromTradeDetail?: () => void;
}

interface SubTabItem {
  id: JournalSubPage;
  labelKey: 'overview' | 'trades' | 'journals' | 'analytics' | 'calendar' | 'connections';
  icon: React.ComponentType<{ className?: string }>;
}

const JOURNAL_SUBTABS: SubTabItem[] = [
  { id: 'overview', labelKey: 'overview', icon: LayoutDashboard },
  { id: 'trades', labelKey: 'trades', icon: ArrowLeftRight },
  { id: 'journals', labelKey: 'journals', icon: BookMarked },
  { id: 'analytics', labelKey: 'analytics', icon: BarChart3 },
  { id: 'calendar', labelKey: 'calendar', icon: Calendar },
  { id: 'connections', labelKey: 'connections', icon: Cable },
];

export const SubNavBar: React.FC<SubNavBarProps> = ({
  activeSection,
  journalSubPage,
  onSelectJournalSubPage,
  isInspectingTrade = false,
  onBackFromTradeDetail,
}) => {
  const { t, isRTL } = useTranslation();

  // If in Journal section: render the 6 feature subtabs
  if (activeSection === 'journal') {
    return (
      <div className="w-full border-b border-slate-800/80 bg-[#0B0F17]/80 backdrop-blur-xs px-4 sm:px-6 py-2">
        <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          {/* Subtabs list */}
          <div className="flex items-center gap-1.5 min-w-max">
            {JOURNAL_SUBTABS.map((tab) => {
              const isActive = !isInspectingTrade && journalSubPage === tab.id;
              const Icon = tab.icon;
              const label = t(`nav.${tab.labelKey}`);

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (isInspectingTrade && onBackFromTradeDetail) {
                      onBackFromTradeDetail();
                    }
                    onSelectJournalSubPage(tab.id);
                  }}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-xs'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Quick Return to Trades button if viewing a trade */}
          {isInspectingTrade && onBackFromTradeDetail && (
            <button
              type="button"
              onClick={onBackFromTradeDetail}
              className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              {isRTL ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
              <span>{t('common.back')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // If in Settings section: render Settings sub-navigation / title indicator
  if (activeSection === 'settings') {
    return (
      <div className="w-full border-b border-slate-800/80 bg-[#0B0F17]/80 backdrop-blur-xs px-4 sm:px-6 py-2">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <SettingsIcon className="h-3.5 w-3.5" />
            <span>{t('nav.settings')}</span>
          </div>
          <span className="text-slate-500">•</span>
          <span className="text-slate-400 text-[11px]">{t('pages.settings.subtitle')}</span>
        </div>
      </div>
    );
  }

  // If in News section: render News & Calendar sub-navigation
  if (activeSection === 'news') {
    return (
      <div className="w-full border-b border-slate-800/80 bg-[#0B0F17]/80 backdrop-blur-xs px-4 sm:px-6 py-2">
        <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold shadow-xs">
              <Newspaper className="h-3.5 w-3.5" />
              <span>{t('bottomNav.news')}</span>
            </div>
            <span className="text-slate-500">•</span>
            <span className="text-slate-400 text-[11px]">تقویم رویدادهای اقتصادی و نشست‌های بازار فارکس</span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>SESSIONS & CALENDAR</span>
          </span>
        </div>
      </div>
    );
  }

  // If in temporary sections (Video, Messages, Education):
  const sectionConfig: Record<
    'video' | 'messages' | 'education',
    { icon: React.ComponentType<{ className?: string }>; titleKey: string }
  > = {
    video: { icon: Video, titleKey: 'bottomNav.video' },
    messages: { icon: MessageSquare, titleKey: 'bottomNav.messages' },
    education: { icon: GraduationCap, titleKey: 'bottomNav.education' },
  };

  const currentConfig = sectionConfig[activeSection as keyof typeof sectionConfig];
  const SectionIcon = currentConfig?.icon || Newspaper;

  return (
    <div className="w-full border-b border-slate-800/80 bg-[#0B0F17]/80 backdrop-blur-xs px-4 sm:px-6 py-2">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
          <SectionIcon className="h-3.5 w-3.5" />
          <span>{currentConfig ? t(currentConfig.titleKey) : activeSection}</span>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
          {t('placeholder.comingSoon')}
        </span>
      </div>
    </div>
  );
};
