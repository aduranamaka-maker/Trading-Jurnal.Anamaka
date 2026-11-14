import React, { useState, useRef, useEffect } from 'react';
import { Plus, TrendingUp, BookMarked } from 'lucide-react';
import { useTranslation } from '../../i18n';

interface JournalFabProps {
  onOpenNewTrade: () => void;
  onOpenNewJournal: () => void;
}

export const JournalFab: React.FC<JournalFabProps> = ({
  onOpenNewTrade,
  onOpenNewJournal,
}) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed bottom-20 sm:bottom-22 end-5 sm:end-7 z-35 flex flex-col items-end gap-2.5"
    >
      {/* Expandable Speed-Dial Actions */}
      <div
        className={`flex flex-col items-end gap-2 transition-all duration-200 origin-bottom ${
          isOpen
            ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
            : 'opacity-0 translate-y-3 scale-95 pointer-events-none'
        }`}
        aria-hidden={!isOpen}
      >
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            onOpenNewJournal();
          }}
          className="group flex items-center gap-2.5 rounded-full border border-[#2D313E] bg-[#181A21] px-4 py-2.5 text-xs font-semibold text-[#DFE5EB] shadow-xl backdrop-blur-md transition-all duration-150 hover:border-[#EF233C]/60 hover:bg-[#20232C] cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{t('journals.createJournal')}</span>
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EF233C]/15 text-[#EF233C] transition-transform duration-150 group-hover:scale-105">
            <BookMarked className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            onOpenNewTrade();
          }}
          className="group flex items-center gap-2.5 rounded-full border border-[#EF233C]/40 bg-[#181A21] px-4 py-2.5 text-xs font-semibold text-[#DFE5EB] shadow-xl backdrop-blur-md transition-all duration-150 hover:border-[#EF233C] hover:bg-[#20232C] cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{t('header.logTrade')}</span>
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EF233C] text-white shadow-[0_2px_10px_rgba(239,35,60,0.35)] transition-transform duration-150 group-hover:scale-105">
            <TrendingUp className="h-3.5 w-3.5" />
          </span>
        </button>
      </div>

      {/* Main Animated Circular + Button */}
      <div className={`relative ${isOpen ? '' : 'tj-fab-float'}`}>
        {!isOpen && (
          <span
            aria-hidden="true"
            className="tj-fab-halo pointer-events-none absolute inset-0 rounded-full bg-[#EF233C]/35"
          />
        )}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={t('journals.createJournal')}
          aria-expanded={isOpen}
          title={t('journals.createJournal')}
          className="group relative flex h-14 w-14 items-center justify-center rounded-full bg-[#EF233C] hover:bg-[#D90429] text-white shadow-[0_8px_24px_rgba(239,35,60,0.45)] transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#EF233C] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]"
        >
          <Plus
            className={`h-6 w-6 stroke-[2.5] transition-transform duration-200 ${
              isOpen ? 'rotate-45' : 'group-hover:rotate-90'
            }`}
          />
        </button>
      </div>
    </div>
  );
};
