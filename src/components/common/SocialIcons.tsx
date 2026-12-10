import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Instagram Reels-inspired video icon matching Lucide's 24x24, strokeWidth=2 geometry.
 */
export const ReelsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <path d="M3 8.5h18" />
    <path d="m8.2 3 2.3 5.5" />
    <path d="m13.5 3 2.3 5.5" />
    <path d="m10.25 11.75 5 3-5 3v-6Z" />
  </svg>
);

/**
 * Instagram Direct / Messages-inspired chat bubble icon matching Lucide's 24x24, strokeWidth=2 geometry.
 */
export const InstagramMessageIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M8.2 19.1A8.5 8.5 0 1 0 4.9 16.2L3.5 20.5Z" />
    <path d="m7.75 13 2.85-3 2.5 2.3L16.25 9.2" />
  </svg>
);
