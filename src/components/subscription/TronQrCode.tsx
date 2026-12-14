import React, { useState } from 'react';
import { Copy, Check, QrCode as QrIcon } from 'lucide-react';
import { useTranslation } from '../../i18n';

interface TronQrCodeProps {
  address: string;
  size?: number;
}

export const TronQrCode: React.FC<TronQrCodeProps> = ({
  address,
  size = 200,
}) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(
    address
  )}&margin=8`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const input = document.createElement('input');
      input.value = address;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      {/* QR Code Container */}
      <div className="relative p-3 bg-white rounded-2xl shadow-xl border border-slate-700/50 flex items-center justify-center">
        {!imgError ? (
          <img
            src={qrImageUrl}
            alt={t('subscription.qrCodeAlt')}
            width={size}
            height={size}
            className="rounded-lg object-contain"
            onError={() => setImgError(true)}
          />
        ) : (
          <div
            style={{ width: size, height: size }}
            className="flex flex-col items-center justify-center text-slate-800 p-4 text-center bg-slate-100 rounded-lg"
          >
            <QrIcon className="h-12 w-12 text-slate-600 mb-2" />
            <span className="text-xs font-mono break-all font-semibold">{address}</span>
          </div>
        )}

        <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 bg-slate-900 border border-slate-700 text-[10px] font-mono font-bold text-emerald-400 px-2 py-0.5 rounded-full shadow-md whitespace-nowrap">
          TRON (TRC20)
        </div>
      </div>

      {/* Address & Copy Action */}
      <div className="w-full max-w-md mt-2">
        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-800 bg-slate-950/80">
          <span className="font-mono text-xs sm:text-sm text-slate-200 select-all truncate">
            {address}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0 cursor-pointer ${
              copied
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
            }`}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>{t('common.copied')}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-400" />
                <span>{t('support.copyAddress')}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
