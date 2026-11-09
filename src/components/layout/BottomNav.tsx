import React from 'react';
import {
  BookOpen,
  Newspaper,
  Video,
  MessageSquare,
  GraduationCap,
  Settings,
} from 'lucide-react';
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
  { id: 'video', labelKey: 'video', icon: Video },
  { id: 'messages', labelKey: 'messages', icon: MessageSquare },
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
      className="fixed bottom-0 inset-x-0 z-40 bg-[#0B0F17]/95 dark:bg-[#0B0F17]/95 backdrop-blur-md border-t border-slate-800 shadow-[0_-8px_24px_rgba(0,0,0,0.4)]"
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
                className="pointer-events-none absolute bottom-full mb-2.5 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-all duration-150 scale-90 group-hover:scale-100 z-50 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900/95 px-2.5 py-1 text-[11px] font-medium text-slate-200 shadow-xl backdrop-blur-xs"
              >
                {label}
                {/* Arrow pointing down */}
                <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-px border-4 border-transparent border-t-slate-700" />
              </div>

              {/* Icon-Only Button */}
              <button
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={label}
                aria-label={label}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex items-center justify-center p-2.5 sm:p-3 rounded-xl transition-all duration-150 cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
                  isActive
                    ? 'text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 shadow-xs shadow-emerald-500/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <Icon className={`h-5 w-5 sm:h-5.5 sm:w-5.5 transition-transform duration-150 ${isActive ? 'scale-110' : 'group-hover:scale-105'}`} />

                {/* Active Indicator Pip */}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1 left-1/2 -translate-x-1/2 h-1 w-4 sm:w-5 rounded-full bg-emerald-400 shadow-xs shadow-emerald-400"
                  />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </nav>
  );
};
