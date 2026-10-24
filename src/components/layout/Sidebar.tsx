import React from 'react';
import {
  LayoutDashboard,
  BookOpen,
  ArrowLeftRight,
  BarChart3,
  Calendar,
  Cable,
  Settings,
  X,
  TrendingUp,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from '../../i18n';

export type NavPage =
  | 'overview'
  | 'journals'
  | 'trades'
  | 'analytics'
  | 'calendar'
  | 'connections'
  | 'settings'
  | 'subscription'
  | 'admin_orders';

interface SidebarProps {
  currentPage: NavPage;
  onNavigate: (page: NavPage) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isAdmin?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  isAdmin = false,
}) => {
  const { t, isRTL, language } = useTranslation();

  const navItems: { id: NavPage; label: string; icon: React.ReactNode; isSpecial?: boolean }[] = [
    { id: 'overview', label: t('nav.overview'), icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'journals', label: t('nav.journals'), icon: <BookOpen className="h-4 w-4" /> },
    { id: 'trades', label: t('nav.trades'), icon: <ArrowLeftRight className="h-4 w-4" /> },
    { id: 'analytics', label: t('nav.analytics'), icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'calendar', label: t('nav.calendar'), icon: <Calendar className="h-4 w-4" /> },
    { id: 'connections', label: t('nav.connections'), icon: <Cable className="h-4 w-4" /> },
    {
      id: 'subscription',
      label: language === 'fa' ? 'خرید اشتراک' : 'Subscription',
      icon: <Sparkles className="h-4 w-4 text-emerald-400" />,
      isSpecial: true,
    },
    { id: 'settings', label: t('nav.settings'), icon: <Settings className="h-4 w-4" /> },
  ];

  if (isAdmin) {
    navItems.push({
      id: 'admin_orders',
      label: language === 'fa' ? 'بررسی پرداخت‌ها' : 'Admin Orders',
      icon: <ShieldCheck className="h-4 w-4 text-purple-400" />,
    });
  }

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed top-0 bottom-0 z-50 flex w-64 flex-col border-slate-800 bg-[#0B0F17] transition-transform duration-200 lg:static lg:translate-x-0 ${
          isRTL
            ? 'right-0 border-l ' + (mobileOpen ? 'translate-x-0' : 'translate-x-full')
            : 'left-0 border-r ' + (mobileOpen ? 'translate-x-0' : '-translate-x-full')
        }`}
      >
        {/* Brand Zone */}
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-base tracking-tight text-slate-100 font-sans">
                {t('app.name')}
              </span>
              <span className="text-[10px] text-slate-500 font-mono tracking-wider uppercase">
                {t('app.tagline')}
              </span>
            </div>
          </div>
          <button
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="p-1 text-slate-400 hover:text-slate-200 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation list */}
        <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-800/90 text-emerald-400 font-semibold shadow-xs'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
              >
                <span className={isActive ? 'text-emerald-400' : 'text-slate-400'}>
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer info */}
        <div className="border-t border-slate-800/80 p-4">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-slate-400">{t('app.environment')}</span>
              <span className="font-mono text-emerald-400 text-[10px]">{t('app.localPrototype')}</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {t('app.storageNotice')}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
};

