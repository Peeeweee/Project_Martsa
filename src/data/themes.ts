import type { FieldThemeId, SchoolColors, UIThemeId, VenueConfig, VenueType } from '../types/band';

export interface UIThemePalette {
  id: UIThemeId;
  name: string;
  description: string;
  isDark: boolean;
  bgApp: string;
  dotColor: string;
  bgPanel: string;
  bgCard: string;
  bgHover: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentText: string;
}

export const UI_THEMES: Record<UIThemeId, UIThemePalette> = {
  'larga-light': {
    id: 'larga-light',
    name: 'Martsa Paper (Light)',
    description: 'Warm alabaster studio with 1px hairlines and Brass Vermilion signal accents.',
    isDark: false,
    bgApp: '#f5f3ee',
    dotColor: 'rgba(17, 17, 19, 0.08)',
    bgPanel: '#ffffff',
    bgCard: '#efede8',
    bgHover: '#e7e4dc',
    border: 'rgba(17, 17, 19, 0.11)',
    borderStrong: '#17171a',
    textPrimary: '#111113',
    textSecondary: '#686870',
    accent: '#e5482b',
    accentText: '#ffffff',
  },
  'larga-dark': {
    id: 'larga-dark',
    name: 'Obsidian Studio (Dark)',
    description: 'Eye-friendly soft charcoal studio with low-glare elevation layers and warm vermilion signal.',
    isDark: true,
    bgApp: '#111317',
    dotColor: 'rgba(255, 255, 255, 0.035)',
    bgPanel: '#181b21',
    bgCard: '#20242c',
    bgHover: '#282d37',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.15)',
    textPrimary: '#e4e7ee',
    textSecondary: '#949ba8',
    accent: '#f06449',
    accentText: '#ffffff',
  },
  'midnight-navy': {
    id: 'midnight-navy',
    name: 'Championship Navy',
    description: 'Classic marching band navy & gold editorial palette.',
    isDark: true,
    bgApp: '#071022',
    dotColor: '#1e3a5f',
    bgPanel: '#0d1b36',
    bgCard: '#13264a',
    bgHover: '#1b3566',
    border: '#244178',
    borderStrong: '#f59e0b',
    textPrimary: '#f8fafc',
    textSecondary: '#93b4e0',
    accent: '#f59e0b',
    accentText: '#0f172a',
  },
  'custom-school': {
    id: 'custom-school',
    name: 'School Colors',
    description: 'Clean paper workspace accented with your own band or school colors.',
    isDark: false,
    bgApp: '#fafaf9',
    dotColor: '#d6d3d1',
    bgPanel: '#ffffff',
    bgCard: '#f5f5f4',
    bgHover: '#e7e5e4',
    border: '#e4e4e7',
    borderStrong: '#18181b',
    textPrimary: '#09090b',
    textSecondary: '#71717a',
    accent: '#e11d48',
    accentText: '#ffffff',
  },
};

export function resolveUITheme(id: UIThemeId, schoolColors: SchoolColors): UIThemePalette {
  const base = UI_THEMES[id] ?? UI_THEMES['larga-light'];
  if (id !== 'custom-school') return base;
  return {
    ...base,
    accent: schoolColors.primary,
    borderStrong: schoolColors.primary,
  };
}

export interface FieldThemePalette {
  id: FieldThemeId;
  name: string;
  surface: string;
  surfaceAlt: string;
  endzone: string;
  lineMajor: string;
  lineMinor: string;
  hashMark: string;
  labelText: string;
  outsideBg: string;
}

export const FIELD_THEMES: Record<FieldThemeId, FieldThemePalette> = {
  'turf-green': {
    id: 'turf-green',
    name: 'Stadium Turf',
    surface: '#2d6a36',
    surfaceAlt: '#265c2e',
    endzone: '#1d4723',
    lineMajor: 'rgba(255, 255, 255, 0.88)',
    lineMinor: 'rgba(255, 255, 255, 0.16)',
    hashMark: 'rgba(255, 255, 255, 0.72)',
    labelText: 'rgba(255, 255, 255, 0.82)',
    outsideBg: '#1c3d21',
  },
  'hardwood-gym': {
    id: 'hardwood-gym',
    name: 'Hardwood Gym',
    surface: '#c68b53',
    surfaceAlt: '#bc814a',
    endzone: '#9e6837',
    lineMajor: 'rgba(255, 255, 255, 0.9)',
    lineMinor: 'rgba(60, 32, 10, 0.16)',
    hashMark: 'rgba(255, 255, 255, 0.75)',
    labelText: 'rgba(255, 255, 255, 0.88)',
    outsideBg: '#472c15',
  },
  'street-asphalt': {
    id: 'street-asphalt',
    name: 'Street Asphalt',
    surface: '#2e333b',
    surfaceAlt: '#292e36',
    endzone: '#1f2329',
    lineMajor: 'rgba(250, 204, 21, 0.88)',
    lineMinor: 'rgba(255, 255, 255, 0.14)',
    hashMark: 'rgba(255, 255, 255, 0.5)',
    labelText: 'rgba(250, 204, 21, 0.9)',
    outsideBg: '#181b20',
  },
  'blueprint': {
    id: 'blueprint',
    name: 'Blueprint Grid',
    surface: '#0d2b52',
    surfaceAlt: '#0b2547',
    endzone: '#091f3b',
    lineMajor: 'rgba(125, 211, 252, 0.8)',
    lineMinor: 'rgba(125, 211, 252, 0.2)',
    hashMark: 'rgba(186, 230, 253, 0.65)',
    labelText: 'rgba(186, 230, 253, 0.9)',
    outsideBg: '#061529',
  },
  'high-contrast': {
    id: 'high-contrast',
    name: 'Clean Print',
    surface: '#ffffff',
    surfaceAlt: '#f8fafc',
    endzone: '#e2e8f0',
    lineMajor: 'rgba(15, 23, 42, 0.85)',
    lineMinor: 'rgba(15, 23, 42, 0.14)',
    hashMark: 'rgba(15, 23, 42, 0.55)',
    labelText: 'rgba(15, 23, 42, 0.78)',
    outsideBg: '#e4e4e7',
  },
};

export const DEFAULT_VENUES: Record<VenueType, VenueConfig> = {
  football: {
    type: 'football',
    width: 120,
    height: 64,
    unitLabel: 'yds',
    markers: {
      showGrid: true,
      gridStep: 5,
      showNumbers: true,
      markerCount: 9,
      showMidMarkers: true,
      midMarkerColor: '#facc15',
      showSideMarkers: true,
      sideMarkerMax: 45,
      sideMarkerStep: 5,
      showHashes: true,
      showCenterMark: true,
    },
  },
  parade: {
    type: 'parade',
    width: 100,
    height: 40,
    unitLabel: 'steps',
    markers: {
      showGrid: true,
      gridStep: 5,
      showNumbers: true,
      markerCount: 9,
      showMidMarkers: false,
      midMarkerColor: '#facc15',
      showSideMarkers: true,
      sideMarkerMax: 45,
      sideMarkerStep: 5,
      showHashes: true,
      showCenterMark: true,
    },
  },
  gym: {
    type: 'gym',
    width: 94,
    height: 50,
    unitLabel: 'ft',
    markers: {
      showGrid: true,
      gridStep: 4,
      showNumbers: true,
      markerCount: 7,
      showMidMarkers: true,
      midMarkerColor: '#facc15',
      showSideMarkers: true,
      sideMarkerMax: 45,
      sideMarkerStep: 5,
      showHashes: true,
      showCenterMark: true,
    },
  },
  stage: {
    type: 'stage',
    width: 80,
    height: 48,
    unitLabel: 'ft',
    markers: {
      showGrid: true,
      gridStep: 4,
      showNumbers: true,
      markerCount: 7,
      showMidMarkers: false,
      midMarkerColor: '#facc15',
      showSideMarkers: true,
      sideMarkerMax: 45,
      sideMarkerStep: 5,
      showHashes: false,
      showCenterMark: true,
    },
  },
  custom: {
    type: 'custom',
    width: 100,
    height: 60,
    unitLabel: 'steps',
    markers: {
      showGrid: true,
      gridStep: 5,
      showNumbers: true,
      markerCount: 9,
      showMidMarkers: false,
      midMarkerColor: '#facc15',
      showSideMarkers: true,
      sideMarkerMax: 45,
      sideMarkerStep: 5,
      showHashes: false,
      showCenterMark: true,
    },
  },
};

export const UNIFORM_PRESETS = [
  { name: 'Classic Black & White', jacket: '#18181b', trousers: '#111827', bib: '#f8fafc', plume: '#ffffff', flag: '#a855f7' },
  { name: 'Royal Navy & Gold', jacket: '#1e3a8a', trousers: '#0f172a', bib: '#fef08a', plume: '#f59e0b', flag: '#eab308' },
  { name: 'Crimson & Cream', jacket: '#991b1b', trousers: '#1c1917', bib: '#fef3c7', plume: '#ffffff', flag: '#ef4444' },
  { name: 'Emerald & White', jacket: '#065f46', trousers: '#064e3b', bib: '#ffffff', plume: '#34d399', flag: '#10b981' },
];

export const VENUE_LABELS: Record<VenueType, string> = {
  football: 'Football Field',
  parade: 'Street Parade',
  gym: 'Indoor Gym',
  stage: 'Open Stage',
  custom: 'Custom Size',
};
