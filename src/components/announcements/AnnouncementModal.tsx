import React, { useEffect, useState, useCallback } from 'react';
import { X, ExternalLink, Megaphone, Loader2 } from 'lucide-react';
import { AnnouncementRecord } from '../../types/announcements';
import { sanitizeHttpsUrl } from '../../services/announcementService';
import { AnnouncementPoster } from './AnnouncementPoster';
import { useTranslation } from '../../i18n';

interface AnnouncementModalProps {
  announcement: AnnouncementRecord | null;
  queueCount?: number;
  isDismissing?: boolean;
  onDismiss: (announcement: AnnouncementRecord) => void;
}

export const AnnouncementModal: React.FC<AnnouncementModalProps> = ({
  announcement,
  queueCount = 1,
  isDismissing = false,
  onDismiss,
}) => {
  const { t } = useTranslation();
  const [posterVisible, setPosterVisible] = useState(false);

  const handlePosterVisibility = useCallback((visible: boolean) => {
    setPosterVisible(visible);
  }, []);

  useEffect(() => {
    setPosterVisible(false);
  }, [announcement?.id, announcement?.poster_path]);

  useEffect(() => {
    if (!announcement || !announcement.dismissible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDismissing) {
        onDismiss(announcement);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [announcement, isDismissing, onDismiss]);

  if (!announcement) {
    return null;
  }

  const safeHref = sanitizeHttpsUrl(announcement.target_url);
  const buttonLabel = announcement.button_text?.trim();
  const showCtaButton = Boolean(safeHref && buttonLabel);
  const canDismiss = Boolean(announcement.dismissible);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`announcement-modal-title-${announcement.id}`}
    >
      <div className="tj-card relative w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden rounded-2xl border border-[#252833] bg-[#181A21] shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        {/* Top dismiss X button ONLY when dismissible === true */}
        {canDismiss && (
          <button
            type="button"
            disabled={isDismissing}
            onClick={() => onDismiss(announcement)}
            aria-label={t('common.close')}
            className="absolute top-3 end-3 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-[#343847] bg-[#111217]/85 text-[#DFE5EB] hover:bg-[#EF233C] hover:border-[#EF233C] hover:text-white transition-colors shadow-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isDismissing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <X className="h-4 w-4" />
            )}
          </button>
        )}

        {/* Private storage poster image (hidden cleanly if absent or failed) */}
        {announcement.poster_path && (
          <div
            className={
              posterVisible
                ? 'w-full shrink-0 bg-[#0D0E12] overflow-hidden border-b border-[#252833]'
                : 'sr-only'
            }
          >
            <AnnouncementPoster
              posterPath={announcement.poster_path}
              alt={announcement.title || t('common.announcementPosterAlt')}
              onVisibilityChange={handlePosterVisibility}
              className="w-full max-h-56 sm:max-h-64 object-cover block"
            />
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25">
              <Megaphone className="h-4 w-4" />
            </span>

            <div className={`min-w-0 flex-1 ${canDismiss && !posterVisible ? 'pe-9' : ''}`}>
              <h2
                id={`announcement-modal-title-${announcement.id}`}
                className="text-base sm:text-lg font-bold text-[#DFE5EB] leading-snug break-words"
              >
                {announcement.title}
              </h2>
            </div>
          </div>

          {announcement.body && (
            <p className="text-xs sm:text-sm text-[#C8D0DA] leading-relaxed whitespace-pre-line break-words">
              {announcement.body}
            </p>
          )}
        </div>

        {/* Footer CTA / Queue indicator */}
        {(showCtaButton || queueCount > 1) && (
          <div className="shrink-0 border-t border-[#252833] px-5 py-3.5 sm:px-6 flex items-center justify-between gap-3 bg-[#14161C]/60">
            <div>
              {queueCount > 1 && (
                <span className="text-[11px] font-mono text-[#98A1AD]">
                  1 / {queueCount}
                </span>
              )}
            </div>

            {showCtaButton && safeHref && (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] transition-colors shadow-[0_2px_10px_rgba(239,35,60,0.28)]"
              >
                <span>{buttonLabel}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
