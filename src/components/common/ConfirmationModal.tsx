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
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0F172A] p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {isDestructive && (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
            )}
            <div>
              <h3 className="text-base font-semibold text-slate-100">{title}</h3>
              <p className="mt-1 text-sm text-slate-400">{message}</p>
            </div>
          </div>
          <button
            onClick={onCancel}
            aria-label={t('common.close')}
            className="text-slate-500 hover:text-slate-300 transition-colors p-1 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-800 transition-colors"
          >
            {actualCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-medium text-white rounded-lg transition-colors ${
              isDestructive
                ? 'bg-rose-600 hover:bg-rose-500 shadow-sm'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {actualConfirm}
          </button>
        </div>
      </div>
    </div>
  );
};
