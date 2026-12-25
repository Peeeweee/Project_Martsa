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

export const JiggyCamera3DIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`jiggy-icon ${className}`}>
    <rect x="3" y="6.5" width="13.5" height="11" rx="3" fill="#38bdf8" fillOpacity="0.28" stroke="currentColor" strokeWidth="2" />
    <path d="M16.5 10L21 7.5V16.5L16.5 14V10Z" fill="#0ea5e9" fillOpacity="0.35" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <circle cx="9.75" cy="12" r="2.2" fill="#facc15" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export const JiggyExportIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`jiggy-icon ${className}`}>
    <path d="M12 3V14M12 3L8 7M12 3L16 7" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5 14V17.5C5 18.9 6.1 20 7.5 20H16.5C17.9 20 19 18.9 19 17.5V14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const JiggyTempoIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`jiggy-icon ${className}`}>
    <path d="M6.5 20L10.5 4.5C10.8 3.6 11.4 3 12 3C12.6 3 13.2 3.6 13.5 4.5L17.5 20H6.5Z" fill="#f59e0b" fillOpacity="0.24" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <path d="M12 16L17.5 7.5" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="15.8" cy="10" r="1.8" fill="#f59e0b" />
  </svg>
);

export const JiggyBandShieldIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`jiggy-icon ${className}`}>
    <path
      d="M12 3L19 6V11.8C19 16.3 15.9 19.8 12 21C8.1 19.8 5 16.3 5 11.8V6L12 3Z"
      fill="#E5482B"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M9 11.5L12 8.5L15 11.5L12 14.5L9 11.5Z" fill="#E5482B" />
  </svg>
);

export const JiggyDrillBinderIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`jiggy-icon ${className}`}>
    <path
      d="M3.5 7.5C3.5 6.1 4.6 5 6 5H9.6L11.4 7H18C19.4 7 20.5 8.1 20.5 9.5V17C20.5 18.4 19.4 19.5 18 19.5H6C4.6 19.5 3.5 18.4 3.5 17V7.5Z"
      fill="#f59e0b"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M7.5 12.5H16.5M7.5 15.5H13" stroke="#E5482B" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const JiggySaveFloppyIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`jiggy-icon ${className}`}>
    <path
      d="M5 4.5C5 3.9 5.4 3.5 6 3.5H15.8L20.5 8.2V19C20.5 19.6 20.1 20 19.5 20H6C5.4 20 5 19.6 5 19V4.5Z"
      fill="#10b981"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <rect x="8.5" y="3.5" width="6.5" height="5" rx="1" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.6" />
    <rect x="8" y="13" width="8" height="7" rx="1" fill="#10b981" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);
