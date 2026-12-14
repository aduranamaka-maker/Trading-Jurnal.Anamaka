import React from 'react';
import { Megaphone, ExternalLink } from 'lucide-react';
import { AnnouncementRecord } from '../../types/announcements';
import { sanitizeHttpsUrl } from '../../services/announcementService';
import { AnnouncementPoster } from './AnnouncementPoster';
import { useTranslation } from '../../i18n';

interface AnnouncementHeaderBarProps {
  announcements: AnnouncementRecord[];
}

export const AnnouncementHeaderBar: React.FC<AnnouncementHeaderBarProps> = ({
  announcements,
}) => {
  const { t } = useTranslation();

  if (!announcements || announcements.length === 0) {
    return null;
  }

  return (
    <div
      className="relative z-10 mx-4 sm:mx-6 mt-3 space-y-2 max-h-[30vh] overflow-y-auto pe-0.5"
      aria-label={t('common.announcementsAria')}
    >
      {announcements.map((item) => {
        const safeHref = sanitizeHttpsUrl(item.target_url);
        const buttonLabel = item.button_text?.trim();
        const showButton = Boolean(safeHref && buttonLabel);

        return (
          <div
            key={`${item.id}-${item.revision}`}
            role="region"
            aria-label={item.title || t('common.announcementAria')}
            className="tj-card rounded-xl border border-[#EF233C]/40 bg-[#161820] px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
              {item.poster_path ? (
                <AnnouncementPoster
                  posterPath={item.poster_path}
                  alt={item.title || t('common.announcementPosterAlt')}
                  className="h-12 w-16 sm:h-12 sm:w-20 rounded-lg object-cover shrink-0 border border-[#252833]"
                />
              ) : null}

              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25">
                  <Megaphone className="h-3.5 w-3.5" />
                </span>

                <div className="min-w-0 flex-1">
                  {item.title && (
                    <h3 className="text-xs sm:text-sm font-bold text-[#DFE5EB] leading-snug break-words">
                      {item.title}
                    </h3>
                  )}
                  {item.body && (
                    <p className="text-[11px] sm:text-xs text-[#C8D0DA] mt-0.5 leading-relaxed whitespace-pre-line break-words">
                      {item.body}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {showButton && safeHref && (
              <div className="flex items-center justify-end shrink-0">
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] transition-colors shadow-[0_2px_10px_rgba(239,35,60,0.28)] whitespace-nowrap"
                >
                  <span>{buttonLabel}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
