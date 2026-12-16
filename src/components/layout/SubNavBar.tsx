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
  GraduationCap,
} from 'lucide-react';
import { ReelsIcon, InstagramMessageIcon } from '../common/SocialIcons';
import { MainSection } from './BottomNav';
import { useTranslation } from '../../i18n';
import { BrandLogo } from '../common/BrandLogo';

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
      <div className="relative z-20 w-full border-b border-[#252833] bg-[#111217]/90 backdrop-blur-xs px-4 sm:px-6 py-2">
        <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          {/* Brand mark + Subtabs list */}
          <div className="flex items-center gap-1.5 min-w-max">
            <button
              type="button"
              onClick={() => {
                if (isInspectingTrade && onBackFromTradeDetail) {
                  onBackFromTradeDetail();
                }
                onSelectJournalSubPage('overview');
              }}
              title={t('app.name')}
              aria-label={t('app.name')}
              className="flex items-center shrink-0 rounded-lg cursor-pointer hover:opacity-90 transition-opacity"
            >
              <BrandLogo size="sm" />
            </button>
            <div className="h-4 w-px bg-[#252833] mx-1 shrink-0" aria-hidden="true" />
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
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#EF233C] text-white shadow-[0_2px_12px_rgba(239,35,60,0.32)] font-semibold'
                      : 'text-[#98A1AD] hover:text-[#DFE5EB] hover:bg-[#20232C]/70 font-medium'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-white' : 'text-[#98A1AD]'}`} />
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
              className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-lg bg-[#20232C] text-[#DFE5EB] hover:bg-[#2D313E] transition-colors shrink-0 cursor-pointer"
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
      <div className="relative z-20 w-full border-b border-[#252833] bg-[#111217]/90 backdrop-blur-xs px-4 sm:px-6 py-2">
        <div className="flex items-center gap-2.5 text-xs font-medium text-[#C8D0DA]">
          <BrandLogo size="sm" />
          <div className="h-4 w-px bg-[#252833] shrink-0" aria-hidden="true" />
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EF233C] text-white shadow-[0_2px_12px_rgba(239,35,60,0.32)] font-semibold whitespace-nowrap shrink-0">
            <SettingsIcon className="h-3.5 w-3.5" />
            <span>{t('nav.settings')}</span>
          </div>
          <span className="text-[#6C7482]" aria-hidden="true">·</span>
          <span className="text-[#98A1AD] text-[11px] truncate">{t('pages.settings.subtitle')}</span>
        </div>
      </div>
    );
  }

  // If in News section: render News & Calendar sub-navigation
  if (activeSection === 'news') {
    return (
      <div className="relative z-20 w-full border-b border-[#252833] bg-[#111217]/90 backdrop-blur-xs px-4 sm:px-6 py-2">
        <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2.5 text-xs font-medium text-[#C8D0DA]">
            <BrandLogo size="sm" />
            <div className="h-4 w-px bg-[#252833] shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EF233C] text-white shadow-[0_2px_12px_rgba(239,35,60,0.32)] font-semibold whitespace-nowrap shrink-0">
              <Newspaper className="h-3.5 w-3.5" />
              <span>{t('bottomNav.news')}</span>
            </div>
            <span className="text-[#6C7482]" aria-hidden="true">·</span>
            <span className="text-[#98A1AD] text-[11px] whitespace-nowrap">
              {t('economicCalendar.subNavSubtitle')}
            </span>
          </div>
          <span className="text-[10px] font-mono font-semibold text-[#98A1AD] shrink-0">
            {t('economicCalendar.subNavTag')}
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
    video: { icon: ReelsIcon, titleKey: 'bottomNav.video' },
    messages: { icon: InstagramMessageIcon, titleKey: 'bottomNav.messages' },
    education: { icon: GraduationCap, titleKey: 'bottomNav.education' },
  };

  const currentConfig = sectionConfig[activeSection as keyof typeof sectionConfig];
  const SectionIcon = currentConfig?.icon || Newspaper;

  return (
    <div className="relative z-20 w-full border-b border-[#252833] bg-[#111217]/90 backdrop-blur-xs px-4 sm:px-6 py-2">
      <div className="flex items-center gap-2.5 text-xs font-medium text-[#C8D0DA]">
        <BrandLogo size="sm" />
        <div className="h-4 w-px bg-[#252833] shrink-0" aria-hidden="true" />
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EF233C] text-white shadow-[0_2px_12px_rgba(239,35,60,0.32)] font-semibold whitespace-nowrap shrink-0">
          <SectionIcon className="h-3.5 w-3.5" />
          <span>{currentConfig ? t(currentConfig.titleKey) : activeSection}</span>
        </div>
        <span className="text-[#6C7482]" aria-hidden="true">·</span>
        <span className="text-[11px] font-medium text-[#98A1AD]">
          {t('placeholder.comingSoon')}
        </span>
      </div>
    </div>
  );
};
