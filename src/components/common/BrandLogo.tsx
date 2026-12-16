import React from 'react';
import { useTranslation } from '../../i18n';

export const BRAND_LOGO_SRC = '/assets/aistudio/photo_2026-12-16_12-41-58_9ab290e1.jpg';

export type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface BrandLogoProps {
  size?: BrandLogoSize;
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<BrandLogoSize, string> = {
  xs: 'h-6 w-6 rounded-md',
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
  xl: 'h-16 w-16 rounded-2xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  className = '',
  alt,
}) => {
  const { t } = useTranslation();

  return (
    <img
      src={BRAND_LOGO_SRC}
      alt={alt || t('app.name')}
      draggable={false}
      className={`${SIZE_CLASSES[size]} shrink-0 object-cover bg-black select-none shadow-[0_2px_12px_rgba(0,0,0,0.4)] ring-1 ring-white/10 ${className}`.trim()}
    />
  );
};
