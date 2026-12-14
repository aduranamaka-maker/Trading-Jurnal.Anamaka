import React, { useState, useEffect } from 'react';
import { X, AlertCircle, Loader2 } from 'lucide-react';
import { Journal, AccountType } from '../../types';
import { useTranslation } from '../../i18n';

interface JournalFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Omit<Journal, 'id' | 'createdAt' | 'updatedAt'>) => void | Promise<void>;
  editingJournal?: Journal | null;
}

const COLOR_OPTIONS: { key: 'blue' | 'emerald' | 'purple' | 'amber' | 'rose' | 'cyan'; hex: string }[] = [
  { key: 'blue', hex: '#3B82F6' },
  { key: 'emerald', hex: '#10B981' },
  { key: 'purple', hex: '#8B5CF6' },
  { key: 'amber', hex: '#F59E0B' },
  { key: 'rose', hex: '#F43F5E' },
  { key: 'cyan', hex: '#06B6D4' },
];

export const JournalFormModal: React.FC<JournalFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingJournal,
}) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('prop_firm');
  const [broker, setBroker] = useState('');
  const [accountLabel, setAccountLabel] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [initialBalance, setInitialBalance] = useState('100000');
  const [colorTag, setColorTag] = useState('#3B82F6');
  const [status, setStatus] = useState<'active' | 'archived'>('active');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (editingJournal) {
      setName(editingJournal.name);
      setDescription(editingJournal.description);
      setAccountType(editingJournal.accountType || 'prop_firm');
      setBroker(editingJournal.broker || '');
      setAccountLabel(editingJournal.accountLabel || '');
      setCurrency(editingJournal.currency || 'USD');
      setInitialBalance(editingJournal.initialBalance.toString());
      setColorTag(editingJournal.colorTag);
      setStatus(editingJournal.status);
    } else {
      setName('');
      setDescription('');
      setAccountType('prop_firm');
      setBroker('');
      setAccountLabel('');
      setCurrency('USD');
      setInitialBalance('50000');
      setColorTag('#3B82F6');
      setStatus('active');
    }
    setErrors({});
    setIsSaving(false);
  }, [editingJournal, isOpen]);

  if (!isOpen) return null;

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = t('journals.journalNameRequired');
    const numBalance = parseFloat(initialBalance);
    if (isNaN(numBalance) || numBalance <= 0) {
      errs.initialBalance = t('journals.initialBalanceRequired');
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || !validate()) return;

    const numBal = parseFloat(initialBalance);
    const balanceDiff = editingJournal
      ? editingJournal.currentBalance - editingJournal.initialBalance
      : 0;

    setIsSaving(true);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        accountType,
        broker: broker.trim(),
        accountLabel: accountLabel.trim() || broker.trim() || accountType,
        currency,
        initialBalance: numBal,
        currentBalance: numBal + balanceDiff,
        status,
        colorTag,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-[#252833] bg-[#181A21] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#252833] bg-[#14161C]">
          <div>
            <h2 className="text-base font-semibold text-[#DFE5EB]">
              {editingJournal ? t('journals.editJournalTitle') : t('journals.createJournalTitle')}
            </h2>
            <p className="text-xs text-[#98A1AD]">
              {t('journals.segregateSubtitle')}
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1 text-[#98A1AD] hover:text-[#DFE5EB] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg hover:bg-[#20232C] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
              {t('journals.formNameLabel')} <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('journals.namePlaceholder')}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
            />
            {errors.name && (
              <p className="text-[11px] text-rose-400 mt-1 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" /> {errors.name}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('journals.formTypeLabel')} <span className="text-rose-400">*</span>
              </label>
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as AccountType)}
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
              >
                <option value="prop_firm">{t('journals.typePropFirm')}</option>
                <option value="live">{t('journals.typeLive')}</option>
                <option value="demo">{t('journals.typeDemo')}</option>
                <option value="other">{t('journals.typeOther')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('journals.brokerFirmLabel')}
              </label>
              <input
                type="text"
                value={broker}
                onChange={(e) => setBroker(e.target.value)}
                placeholder={t('journals.brokerPlaceholder')}
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
              {t('journals.formDescLabel')}
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('journals.descPlaceholder')}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('journals.formBalanceLabel')} <span className="text-rose-400">*</span>
              </label>
              <input
                type="number"
                step="any"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 font-mono text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
              />
              {errors.initialBalance && (
                <p className="text-[11px] text-rose-400 mt-1">{errors.initialBalance}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('journals.currency')}
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="JPY">JPY (¥)</option>
                <option value="AUD">AUD ($)</option>
                <option value="CAD">CAD ($)</option>
              </select>
            </div>
          </div>

          {/* Color tag */}
          <div>
            <label className="block text-xs font-medium text-[#C8D0DA] mb-1.5">
              {t('journals.accentColor')}
            </label>
            <div className="flex items-center gap-3">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setColorTag(c.hex)}
                  className={`h-7 w-7 rounded-full transition-transform cursor-pointer ${
                    colorTag === c.hex ? 'ring-2 ring-[#EF233C] ring-offset-2 ring-offset-[#181A21] scale-110' : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={t(`colors.${c.key}`)}
                  aria-label={t(`colors.${c.key}`)}
                />
              ))}
            </div>
          </div>

          {/* Status */}
          {editingJournal && (
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.filterByStatus')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStatus('active')}
                  className={`py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    status === 'active'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                      : 'border-[#252833] bg-[#0D0E12] text-[#98A1AD]'
                  }`}
                >
                  {t('common.active')}
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('archived')}
                  className={`py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    status === 'archived'
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                      : 'border-[#252833] bg-[#0D0E12] text-[#98A1AD]'
                  }`}
                >
                  {t('common.archived')}
                </button>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#252833] flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#C8D0DA] hover:text-[#DFE5EB] rounded-lg border border-[#2D313E] bg-[#20232C] hover:bg-[#252833] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-medium text-white bg-[#EF233C] hover:bg-[#D90429] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors shadow-sm cursor-pointer"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
              <span>
                {isSaving
                  ? t('common.saving')
                  : editingJournal
                  ? t('journals.updateJournalBtn')
                  : t('journals.createJournalBtn')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
