import React from 'react';
import {
  BookOpen,
  Newspaper,
  GraduationCap,
  Settings,
} from 'lucide-react';
import { ReelsIcon, InstagramMessageIcon } from '../common/SocialIcons';
import { useTranslation } from '../../i18n';

export type MainSection =
  | 'journal'
  | 'news'
  | 'video'
  | 'messages'
  | 'education'
  | 'settings';

interface BottomNavProps {
  activeSection: MainSection;
  onSelectSection: (section: MainSection) => void;
}

interface BottomNavItem {
  id: MainSection;
  labelKey: 'journal' | 'news' | 'video' | 'messages' | 'education' | 'settings';
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: BottomNavItem[] = [
  { id: 'journal', labelKey: 'journal', icon: BookOpen },
  { id: 'news', labelKey: 'news', icon: Newspaper },
  { id: 'video', labelKey: 'video', icon: ReelsIcon },
  { id: 'messages', labelKey: 'messages', icon: InstagramMessageIcon },
  { id: 'education', labelKey: 'education', icon: GraduationCap },
  { id: 'settings', labelKey: 'settings', icon: Settings },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeSection,
  onSelectSection,
}) => {
  const { t } = useTranslation();

  return (
    <nav
      aria-label="Main Bottom Navigation"
      className="fixed bottom-0 inset-x-0 z-40 bg-[#111217]/95 backdrop-blur-md border-t border-[#252833] shadow-[0_-8px_24px_rgba(0,0,0,0.4)]"
    >
      <div className="max-w-xl mx-auto flex items-center justify-around px-2 sm:px-6 py-2">
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          const label = t(`bottomNav.${item.labelKey}`);
          const Icon = item.icon;

          return (
            <div key={item.id} className="relative group">
              {/* Floating Tooltip Bubble on Hover */}
              <div
                role="tooltip"
                className="pointer-events-none absolute bottom-full mb-2.5 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-all duration-150 scale-90 group-hover:scale-100 z-50 whitespace-nowrap rounded-lg border border-[#343847] bg-[#181A21] px-2.5 py-1 text-[11px] font-medium text-[#DFE5EB] shadow-xl backdrop-blur-xs"
              >
                {label}
                {/* Arrow pointing down */}
                <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-px border-4 border-transparent border-t-[#343847]" />
              </div>

              {/* Icon-Only Button */}
              <button
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={label}
                aria-label={label}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl transition-all duration-150 cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#EF233C]/50 ${
                  isActive
                    ? 'bg-[#EF233C]/14 text-[#EF233C] border border-[#EF233C]/35 dark:bg-[#EF233C] dark:text-white dark:border-transparent dark:shadow-[0_2px_14px_rgba(239,35,60,0.45)]'
                    : 'text-[#98A1AD] hover:text-[#DFE5EB] hover:bg-[#20232C] border border-transparent'
                }`}
              >
                <Icon className={`h-5 w-5 sm:h-[22px] sm:w-[22px] shrink-0 transition-transform duration-150 ${isActive ? 'scale-105' : 'group-hover:scale-105'}`} />
              </button>
            </div>
          );
        })}
      </div>
    </nav>
  );
};
