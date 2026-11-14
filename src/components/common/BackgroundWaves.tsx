import React from 'react';

/**
 * Subtle, faded layered vector wave backdrop aligned with the 60/30/10
 * Red & Gray visual identity in both Dark Mode and Light Mode.
 */
export const BackgroundWaves: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Soft silver/slate fill gradients */}
          <linearGradient id="tj-wave-fill-1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--wave-neutral)" stopOpacity="0" />
            <stop offset="45%" stopColor="var(--wave-neutral)" stopOpacity="var(--wave-fill-alpha-1)" />
            <stop offset="100%" stopColor="var(--wave-neutral)" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="tj-wave-fill-2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="var(--wave-neutral)" stopOpacity="0" />
            <stop offset="55%" stopColor="var(--wave-neutral)" stopOpacity="var(--wave-fill-alpha-2)" />
            <stop offset="100%" stopColor="var(--wave-neutral)" stopOpacity="0" />
          </linearGradient>

          {/* Subtle crimson accent ribbon gradient */}
          <linearGradient id="tj-wave-crimson-fill" x1="10%" y1="20%" x2="95%" y2="85%">
            <stop offset="0%" stopColor="#EF233C" stopOpacity="0" />
            <stop offset="50%" stopColor="#EF233C" stopOpacity="var(--wave-crimson-alpha)" />
            <stop offset="100%" stopColor="#EF233C" stopOpacity="0" />
          </linearGradient>

          {/* Hairline wave contour stroke gradients */}
          <linearGradient id="tj-wave-stroke-neutral" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="var(--wave-neutral)" stopOpacity="0" />
            <stop offset="30%" stopColor="var(--wave-neutral)" stopOpacity="var(--wave-line-alpha)" />
            <stop offset="70%" stopColor="var(--wave-neutral)" stopOpacity="var(--wave-line-alpha)" />
            <stop offset="100%" stopColor="var(--wave-neutral)" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="tj-wave-stroke-crimson" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#EF233C" stopOpacity="0" />
            <stop offset="40%" stopColor="#EF233C" stopOpacity="var(--wave-crimson-line-alpha)" />
            <stop offset="78%" stopColor="#EF233C" stopOpacity="var(--wave-crimson-line-alpha)" />
            <stop offset="100%" stopColor="#EF233C" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Upper sweeping soft neutral wave */}
        <path
          d="M -120 260 C 180 120, 460 350, 780 210 C 1080 80, 1290 220, 1560 110 L 1560 -60 L -120 -60 Z"
          fill="url(#tj-wave-fill-2)"
        />

        {/* Mid-viewport flowing neutral silk ribbon */}
        <path
          d="M -100 540 C 220 420, 490 650, 820 490 C 1120 345, 1320 475, 1560 370 L 1560 580 C 1280 695, 1020 535, 730 670 C 430 810, 160 640, -100 720 Z"
          fill="url(#tj-wave-fill-1)"
        />

        {/* Lower diagonal crimson whisper wave */}
        <path
          d="M -80 760 C 240 620, 560 820, 910 640 C 1180 500, 1360 570, 1560 470 L 1560 960 L -80 960 Z"
          fill="url(#tj-wave-crimson-fill)"
        />

        {/* Delicate harmonic contour lines for crisp fintech elegance */}
        <path
          d="M -100 245 C 210 115, 490 335, 810 195 C 1100 70, 1310 210, 1560 105"
          fill="none"
          stroke="url(#tj-wave-stroke-neutral)"
          strokeWidth="1.2"
        />
        <path
          d="M -100 535 C 220 415, 490 645, 820 485 C 1120 340, 1320 470, 1560 365"
          fill="none"
          stroke="url(#tj-wave-stroke-neutral)"
          strokeWidth="1.2"
        />
        <path
          d="M -100 575 C 235 455, 505 680, 835 520 C 1135 375, 1335 505, 1560 400"
          fill="none"
          stroke="url(#tj-wave-stroke-neutral)"
          strokeWidth="0.9"
        />
        <path
          d="M -80 755 C 240 615, 560 815, 910 635 C 1180 495, 1360 565, 1560 465"
          fill="none"
          stroke="url(#tj-wave-stroke-crimson)"
          strokeWidth="1.25"
        />
        <path
          d="M -80 795 C 255 660, 575 855, 925 675 C 1195 535, 1375 605, 1560 505"
          fill="none"
          stroke="url(#tj-wave-stroke-neutral)"
          strokeWidth="0.9"
        />
      </svg>
    </div>
  );
};
