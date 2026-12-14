import React, { useMemo } from 'react';
import QRCode from 'qrcode';

export interface QrMatrix {
  size: number;
  modules: boolean[];
}

/**
 * Generates a deterministic QR matrix from the raw payload using the `qrcode` library.
 * Encodes the exact input string without any prefix or mutation.
 */
export function generateQrCodeMatrix(value: string): QrMatrix {
  const qr = QRCode.create(value, {
    errorCorrectionLevel: 'M',
  });
  const size = qr.modules.size;
  const raw = qr.modules.data;
  const modules: boolean[] = new Array(size * size);
  for (let i = 0; i < size * size; i++) {
    modules[i] = Boolean(raw[i]);
  }
  return { size, modules };
}

interface WalletQrCodeProps {
  value: string;
  size?: number;
  ariaLabel?: string;
  className?: string;
}

export const WalletQrCode: React.FC<WalletQrCodeProps> = ({
  value,
  size = 200,
  ariaLabel,
  className = '',
}) => {
  const { matrixSize, rects } = useMemo(() => {
    const { size: mSize, modules } = generateQrCodeMatrix(value);
    const quietZone = 3;
    const totalSize = mSize + quietZone * 2;
    const activeRects: Array<{ x: number; y: number }> = [];

    for (let row = 0; row < mSize; row++) {
      for (let col = 0; col < mSize; col++) {
        if (modules[row * mSize + col]) {
          activeRects.push({ x: col + quietZone, y: row + quietZone });
        }
      }
    }

    return {
      matrixSize: totalSize,
      rects: activeRects,
    };
  }, [value]);

  return (
    <div
      className={`inline-flex items-center justify-center rounded-xl bg-white p-2.5 border border-[#D4DCE4] shadow-xs ${className}`}
      dir="ltr"
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${matrixSize} ${matrixSize}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label={ariaLabel || value}
        className="block max-w-full h-auto"
      >
        <rect x={0} y={0} width={matrixSize} height={matrixSize} fill="#FFFFFF" />
        <path
          d={rects.map((r) => `M${r.x},${r.y}h1v1h-1z`).join('')}
          fill="#111217"
        />
      </svg>
    </div>
  );
};
