import React from 'react';

interface IconProps {
  className?: string;
  size?: number;
}

/**
 * Playful, crisp rounded duo-tone SVG icons with micro-jiggle hover animations
 * inspired by modern animated icon packs (Jiggyicons style).
 */
export const JiggyWandIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={`jiggy-icon ${className}`}
  >
    <path
      d="M4 20L15 9"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M15 4V7M15 11V14M10 9H13M17 9H20"
      stroke="#f59e0b"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <circle cx="19" cy="5" r="1.5" fill="#ec4899" />
    <circle cx="9.5" cy="5.5" r="1.2" fill="#38bdf8" />
  </svg>
);

export const JiggyShapesIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={`jiggy-icon ${className}`}
  >
    <circle cx="8" cy="8" r="4" fill="#38bdf8" fillOpacity="0.28" stroke="currentColor" strokeWidth="2" />
    <rect x="13" y="13" width="7" height="7" rx="2" fill="#f59e0b" fillOpacity="0.32" stroke="currentColor" strokeWidth="2" />
    <path d="M16.5 4L20 10H13L16.5 4Z" fill="#ec4899" fillOpacity="0.32" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);

export const JiggySnakeIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={`jiggy-icon ${className}`}
  >
    <path
      d="M4 17C4 13 8 13 10 15C12 17 16 17 16 12C16 7 11 7 11 4"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <circle cx="11" cy="4" r="2.2" fill="#22c55e" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="4" cy="17" r="1.8" fill="#f59e0b" />
  </svg>
);

export const JiggyDiceIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={`jiggy-icon ${className}`}
  >
    <rect
      x="3.5"
      y="3.5"
      width="17"
      height="17"
      rx="4.5"
      fill="#a855f7"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2.1"
    />
    <circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" />
    <circle cx="15.5" cy="8.5" r="1.4" fill="currentColor" />
    <circle cx="12" cy="12" r="1.5" fill="#ec4899" />
    <circle cx="8.5" cy="15.5" r="1.4" fill="currentColor" />
    <circle cx="15.5" cy="15.5" r="1.4" fill="currentColor" />
  </svg>
);

export const JiggyToolsIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={`jiggy-icon ${className}`}
  >
    <path d="M4 7H20M4 12H20M4 17H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <circle cx="9" cy="7" r="2.3" fill="#38bdf8" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="16" cy="12" r="2.3" fill="#f59e0b" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="11" cy="17" r="2.3" fill="#10b981" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

export const JiggySelectIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={`jiggy-icon ${className}`}
  >
    <rect x="4" y="4" width="6" height="6" rx="1.8" fill="#10b981" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.9" />
    <rect x="14" y="4" width="6" height="6" rx="1.8" stroke="currentColor" strokeWidth="1.9" strokeDasharray="2 2" />
    <rect x="4" y="14" width="6" height="6" rx="1.8" fill="#10b981" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.9" />
    <rect x="14" y="14" width="6" height="6" rx="1.8" stroke="currentColor" strokeWidth="1.9" strokeDasharray="2 2" />
  </svg>
);

/**
 * Signature Martsa! Brand Icon (Jiggicons physics-inspired):
 * Crisp duo-tone Marching Snare Drum + crossed drumsticks with bouncy spring jiggle!
 */
export const JiggyMartsaDrumIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={`jiggy-icon ${className}`}
  >
    {/* Crossed Marching Drumsticks */}
    <path
      d="M4.5 5.5L11.5 10.5M19.5 5.5L12.5 10.5"
      stroke="#facc15"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <circle cx="4.5" cy="5.5" r="1.4" fill="#fde047" />
    <circle cx="19.5" cy="5.5" r="1.4" fill="#fde047" />
    {/* Marching Drum Shell */}
    <path
      d="M5 11.5V17.5C5 19.2 8.1 20.5 12 20.5C15.9 20.5 19 19.2 19 17.5V11.5"
      fill="#ef4444"
      fillOpacity="0.32"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Drum Top Rim */}
    <ellipse
      cx="12"
      cy="11.5"
      rx="7"
      ry="2.6"
      fill="#facc15"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="2"
    />
    {/* Classic V-Lace Marching Tension Rods */}
    <path
      d="M7.5 13.8L10 19.4L12 14.2L14 19.4L16.5 13.8"
      stroke="#38bdf8"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
