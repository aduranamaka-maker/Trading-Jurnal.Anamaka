import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useTranslation } from '../../i18n';

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  isDestructive = true,
  onConfirm,
  onCancel,
}) => {
  const { t } = useTranslation();

  if (!isOpen) return null;

  const actualConfirm = confirmLabel || t('common.confirm');
  const actualCancel = cancelLabel || t('common.cancel');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-[#252833] bg-[#181A21] p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {isDestructive && (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EF233C]/12 text-[#EF233C]">
                <AlertTriangle className="h-5 w-5" />
              </div>
            )}
            <div>
              <h3 className="text-base font-semibold text-[#DFE5EB]">{title}</h3>
              <p className="mt-1 text-sm text-[#98A1AD]">{message}</p>
            </div>
          </div>
          <button
            onClick={onCancel}
            aria-label={t('common.close')}
            className="text-[#6C7482] hover:text-[#DFE5EB] transition-colors p-1 shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-[#C8D0DA] hover:text-[#111217] dark:hover:text-white rounded-lg border border-[#343847] bg-[#20232C] hover:bg-[#2D313E] transition-colors cursor-pointer"
          >
            {actualCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors cursor-pointer ${
              isDestructive
                ? 'bg-[#EF233C] hover:bg-[#D90429] shadow-sm'
                : 'bg-[#EF233C] hover:bg-[#D90429]'
            }`}
          >
            {actualConfirm}
          </button>
        </div>
      </div>
    </div>
  );
};
