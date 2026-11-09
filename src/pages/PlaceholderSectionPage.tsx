import React from 'react';
import {
  Newspaper,
  Video,
  MessageSquare,
  GraduationCap,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Layers,
} from 'lucide-react';
import { MainSection } from '../components/layout/BottomNav';
import { useTranslation } from '../i18n';

interface PlaceholderSectionPageProps {
  section: 'news' | 'video' | 'messages' | 'education';
  onBackToJournal: () => void;
}

export const PlaceholderSectionPage: React.FC<PlaceholderSectionPageProps> = ({
  section,
  onBackToJournal,
}) => {
  const { t, isRTL } = useTranslation();

  const sectionDetails: Record<
    'news' | 'video' | 'messages' | 'education',
    {
      icon: React.ComponentType<{ className?: string }>;
      title: string;
      desc: string;
      features: string[];
      accentColor: string;
      tag: string;
    }
  > = {
    news: {
      icon: Newspaper,
      title: t('placeholder.newsTitle'),
      desc: t('placeholder.newsDesc'),
      features: [
        t('placeholder.newsFeature1'),
        t('placeholder.newsFeature2'),
        t('placeholder.newsFeature3'),
      ],
      accentColor: 'from-blue-500/20 to-emerald-500/10',
      tag: 'Macro & Feed',
    },
    video: {
      icon: Video,
      title: t('placeholder.videoTitle'),
      desc: t('placeholder.videoDesc'),
      features: [
        t('placeholder.videoFeature1'),
        t('placeholder.videoFeature2'),
        t('placeholder.videoFeature3'),
      ],
      accentColor: 'from-purple-500/20 to-pink-500/10',
      tag: 'Visual Breakdowns',
    },
    messages: {
      icon: MessageSquare,
      title: t('placeholder.messagesTitle'),
      desc: t('placeholder.messagesDesc'),
      features: [
        t('placeholder.messagesFeature1'),
        t('placeholder.messagesFeature2'),
        t('placeholder.messagesFeature3'),
      ],
      accentColor: 'from-amber-500/20 to-orange-500/10',
      tag: 'Collaboration',
    },
    education: {
      icon: GraduationCap,
      title: t('placeholder.educationTitle'),
      desc: t('placeholder.educationDesc'),
      features: [
        t('placeholder.educationFeature1'),
        t('placeholder.educationFeature2'),
        t('placeholder.educationFeature3'),
      ],
      accentColor: 'from-emerald-500/20 to-teal-500/10',
      tag: 'Academy & Mastery',
    },
  };

  const details = sectionDetails[section] || sectionDetails.news;
  const SectionIcon = details.icon;

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-6 px-2 sm:px-4">
      {/* Hero Card */}
      <div className={`relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br ${details.accentColor} p-6 sm:p-10 backdrop-blur-md shadow-2xl`}>
        {/* Background glow effects */}
        <div className="absolute -top-16 -right-16 h-48 w-48 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col items-center text-center space-y-5 max-w-xl mx-auto">
          {/* Main Icon Frame */}
          <div className="relative">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-slate-900/90 border border-emerald-500/30 text-emerald-400 shadow-xl shadow-emerald-500/10">
              <SectionIcon className="h-10 w-10" />
            </div>
            <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
          </div>

          {/* Status Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/90 border border-slate-700 text-xs font-semibold text-emerald-400">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span>{t('placeholder.comingSoon')}</span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400 font-normal">{t('placeholder.inDevelopment')}</span>
          </div>

          {/* Title & Description */}
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-sans">
              {details.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-lg">
              {details.desc}
            </p>
          </div>

          {/* Return to Journal Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={onBackToJournal}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs sm:text-sm shadow-lg shadow-emerald-600/20 transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
            >
              {isRTL ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
              <span>{t('placeholder.backToJournal')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Planned Feature Roadmap Cards */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 uppercase tracking-wider px-1">
          <Layers className="h-4 w-4 text-emerald-400" />
          <span>نقشه راه و قابلیت‌های کلیدی • Upcoming Capabilities</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {details.features.map((featureText, idx) => (
            <div
              key={idx}
              className="flex flex-col justify-between p-4 rounded-xl border border-slate-800/90 bg-slate-900/60 hover:bg-slate-900/90 transition-colors space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-mono font-bold">
                  0{idx + 1}
                </div>
                <p className="text-xs text-slate-200 leading-relaxed font-medium">
                  {featureText}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800/60 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 text-emerald-400/90">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Q2 Planned</span>
                </span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Clock className="h-3 w-3" />
                  <span>v4.2</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
