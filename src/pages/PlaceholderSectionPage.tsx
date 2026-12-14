import React from 'react';
import {
  Newspaper,
  GraduationCap,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  HeartHandshake,
} from 'lucide-react';
import { ReelsIcon, InstagramMessageIcon } from '../components/common/SocialIcons';
import { useTranslation } from '../i18n';

interface PlaceholderSectionPageProps {
  section: 'news' | 'video' | 'messages' | 'education';
  onBackToJournal: () => void;
  onOpenSupport?: () => void;
}

export const PlaceholderSectionPage: React.FC<PlaceholderSectionPageProps> = ({
  section,
  onBackToJournal,
  onOpenSupport,
}) => {
  const { t, isRTL } = useTranslation();

  const sectionDetails: Record<
    'news' | 'video' | 'messages' | 'education',
    {
      icon: React.ComponentType<{ className?: string }>;
      title: string;
      desc: string;
      accentColor: string;
      tag: string;
    }
  > = {
    news: {
      icon: Newspaper,
      title: t('placeholder.newsTitle'),
      desc: t('placeholder.newsDesc'),
      accentColor: 'from-[#EF233C]/12 via-[#181A21] to-[#111217]',
      tag: 'Macro & Feed',
    },
    video: {
      icon: ReelsIcon,
      title: t('placeholder.videoTitle'),
      desc: t('placeholder.videoDesc'),
      accentColor: 'from-[#EF233C]/12 via-[#181A21] to-[#111217]',
      tag: 'Visual Breakdowns',
    },
    messages: {
      icon: InstagramMessageIcon,
      title: t('placeholder.messagesTitle'),
      desc: t('placeholder.messagesDesc'),
      accentColor: 'from-[#EF233C]/12 via-[#181A21] to-[#111217]',
      tag: 'Collaboration',
    },
    education: {
      icon: GraduationCap,
      title: t('placeholder.educationTitle'),
      desc: t('placeholder.educationDesc'),
      accentColor: 'from-[#EF233C]/12 via-[#181A21] to-[#111217]',
      tag: 'Academy & Mastery',
    },
  };

  const details = sectionDetails[section] || sectionDetails.news;
  const SectionIcon = details.icon;

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-6 px-2 sm:px-4">
      {/* Hero Card */}
      <div className="relative overflow-hidden tj-card rounded-2xl border border-[#252833] bg-[#161820] dark:bg-gradient-to-br dark:from-[#EF233C]/12 dark:via-[#181A21] dark:to-[#111217] p-6 sm:p-10 shadow-2xl">
        {/* Background glow effects */}
        <div className="absolute -top-16 -right-16 h-48 w-48 rounded-full bg-[#EF233C]/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-[#DFE5EB]/5 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col items-center text-center space-y-5 max-w-xl mx-auto">
          {/* Main Icon Frame */}
          <div className="relative">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#0D0E12] border border-[#EF233C]/35 text-[#EF233C] shadow-xl shadow-[#EF233C]/10">
              <SectionIcon className="h-10 w-10" />
            </div>
            <span className="absolute -top-1.5 -right-1.5 flex h-3.5 w-3.5 items-center justify-center">
              <span className="inline-flex rounded-full h-2.5 w-2.5 bg-[#EF233C] shadow-[0_0_8px_rgba(239,35,60,0.6)]" />
            </span>
          </div>

          {/* Status Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0D0E12] border border-[#2D313E] text-xs font-semibold text-[#EF233C]">
            <Sparkles className="h-3.5 w-3.5 text-[#EF233C]" />
            <span>{t('placeholder.comingSoon')}</span>
            <span className="text-[#6C7482]">•</span>
            <span className="text-[#98A1AD] font-normal">{t('placeholder.inDevelopment')}</span>
          </div>

          {/* Title & Description */}
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111217] dark:text-[#DFE5EB] font-sans">
              {details.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#C8D0DA] leading-relaxed max-w-lg">
              {details.desc}
            </p>
          </div>

          {/* Actions: Return to Journal & Support Shortcut */}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onBackToJournal}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#EF233C] hover:bg-[#D90429] text-white font-semibold text-xs sm:text-sm shadow-[0_2px_12px_rgba(239,35,60,0.32)] transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
            >
              {isRTL ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
              <span>{t('placeholder.backToJournal')}</span>
            </button>

            {onOpenSupport && (
              <button
                type="button"
                onClick={onOpenSupport}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#343847] bg-[#0D0E12] hover:bg-[#20232C] hover:border-[#EF233C]/50 text-[#DFE5EB] font-medium text-xs sm:text-sm transition-colors cursor-pointer"
              >
                <HeartHandshake className="h-4 w-4 text-[#EF233C] shrink-0" />
                <span>{t('settings.supportTitle')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
