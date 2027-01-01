import type { InstrumentDefinition, SectionCategory, StarterTemplate } from '../types/band';

export const SECTION_LABELS: Record<SectionCategory, string> = {
  brass: 'Brass',
  woodwinds: 'Woodwinds',
  percussion: 'Percussion',
  colorguard: 'Color Guard',
  majorettes: 'Majorettes',
  props_crew: 'Props Crew',
  leadership: 'Leadership',
  custom: 'Custom Roles',
};

export const SECTION_COLORS: Record<SectionCategory, string> = {
  brass: '#f59e0b',       // Amber Gold
  woodwinds: '#14b8a6',   // Teal
  percussion: '#ef4444',  // Crimson Red
  colorguard: '#a855f7',  // Vibrant Purple
  majorettes: '#ec4899',  // Magenta Pink
  props_crew: '#64748b',  // Slate Gray
  leadership: '#38bdf8',  // Sky Blue
  custom: '#22c55e',      // Emerald
};

export const DEFAULT_INSTRUMENTS: InstrumentDefinition[] = [
  // Brass (Circle)
  { id: 'trumpet', name: 'Trumpet', shortCode: 'TP', category: 'brass', defaultColor: '#f59e0b', shape: 'circle', symbol: '🎺' },
  { id: 'mellophone', name: 'Mellophone / Horn', shortCode: 'ML', category: 'brass', defaultColor: '#fbbf24', shape: 'circle', symbol: '📯' },
  { id: 'trombone', name: 'Trombone', shortCode: 'TB', category: 'brass', defaultColor: '#d97706', shape: 'circle', symbol: 'T' },
  { id: 'baritone', name: 'Baritone / Euphonium', shortCode: 'BR', category: 'brass', defaultColor: '#ea580c', shape: 'circle', symbol: 'B' },
  { id: 'tuba', name: 'Tuba / Sousaphone', shortCode: 'TU', category: 'brass', defaultColor: '#b45309', shape: 'hexagon', symbol: 'Ω' },

  // Woodwinds (Diamond)
  { id: 'flute', name: 'Flute / Piccolo', shortCode: 'FL', category: 'woodwinds', defaultColor: '#2dd4bf', shape: 'diamond', symbol: 'F' },
  { id: 'clarinet', name: 'Clarinet', shortCode: 'CL', category: 'woodwinds', defaultColor: '#14b8a6', shape: 'diamond', symbol: 'C' },
  { id: 'alto_sax', name: 'Alto Saxophone', shortCode: 'AS', category: 'woodwinds', defaultColor: '#0d9488', shape: 'diamond', symbol: '🎷' },
  { id: 'tenor_sax', name: 'Tenor / Bari Sax', shortCode: 'TS', category: 'woodwinds', defaultColor: '#0f766e', shape: 'diamond', symbol: 'S' },

  // Percussion (Square) — includes PH Drum & Lyre Corps (DLC) favorites!
  { id: 'bell_lyre', name: 'Bell Lyre / Glockenspiel', shortCode: 'LY', category: 'percussion', defaultColor: '#38bdf8', shape: 'diamond', symbol: '♪' },
  { id: 'snare', name: 'Snare Drum', shortCode: 'SN', category: 'percussion', defaultColor: '#ef4444', shape: 'square', symbol: '🥁' },
  { id: 'tri_tom', name: 'Tri-Tom (DLC Trio)', shortCode: 'TT', category: 'percussion', defaultColor: '#f97316', shape: 'square', symbol: '3' },
  { id: 'tenors', name: 'Tenors / Quads', shortCode: 'QD', category: 'percussion', defaultColor: '#dc2626', shape: 'square', symbol: 'Q' },
  { id: 'bombo', name: 'Bombo (PH Bass Drum)', shortCode: 'BM', category: 'percussion', defaultColor: '#991b1b', shape: 'square', symbol: '◉' },
  { id: 'bass_drum', name: 'Bass Drum', shortCode: 'BD', category: 'percussion', defaultColor: '#b91c1c', shape: 'square', symbol: 'B' },
  { id: 'cymbals', name: 'Cymbals', shortCode: 'CY', category: 'percussion', defaultColor: '#f87171', shape: 'square', symbol: '◎' },
  { id: 'marimba', name: 'Marimba (Stationary)', shortCode: 'MR', category: 'percussion', defaultColor: '#f43f5e', shape: 'box', symbol: '🎹', isStationary: true, defaultStationaryZone: 'front' },
  { id: 'table_lyre', name: 'Table Lyre (Stationary)', shortCode: 'TL', category: 'percussion', defaultColor: '#06b6d4', shape: 'box', symbol: '♫', isStationary: true, defaultStationaryZone: 'front' },
  { id: 'concert_glock', name: 'Concert Glockenspiel', shortCode: 'GL', category: 'percussion', defaultColor: '#0ea5e9', shape: 'box', symbol: '♪', isStationary: true, defaultStationaryZone: 'front' },
  { id: 'drumset', name: 'Drumset / Trap Kit', shortCode: 'DS', category: 'percussion', defaultColor: '#dc2626', shape: 'box', symbol: '🥁', isStationary: true, defaultStationaryZone: 'back' },
  { id: 'timpani', name: 'Timpani / Concert Bass', shortCode: 'TM', category: 'percussion', defaultColor: '#d97706', shape: 'box', symbol: '◉', isStationary: true, defaultStationaryZone: 'front' },
  { id: 'synth_amp', name: 'Synthesizer / Keyboard', shortCode: 'SY', category: 'percussion', defaultColor: '#8b5cf6', shape: 'box', symbol: '♬', isStationary: true, defaultStationaryZone: 'front' },
  { id: 'pit', name: 'Front Ensemble / Pit', shortCode: 'PT', category: 'percussion', defaultColor: '#fb7185', shape: 'square', symbol: 'P', isStationary: true, defaultStationaryZone: 'front' },

  // Color Guard (Star)
  { id: 'cg_flag', name: 'Color Guard (Flags)', shortCode: 'FG', category: 'colorguard', defaultColor: '#a855f7', shape: 'star', symbol: '⚑' },
  { id: 'cg_rifle', name: 'Color Guard (Rifle)', shortCode: 'RF', category: 'colorguard', defaultColor: '#9333ea', shape: 'star', symbol: '✦' },
  { id: 'cg_sabre', name: 'Color Guard (Sabre)', shortCode: 'SB', category: 'colorguard', defaultColor: '#c084fc', shape: 'star', symbol: '⚔' },
  { id: 'parade_banner', name: 'Parade Banner Bearer', shortCode: 'BN', category: 'colorguard', defaultColor: '#eab308', shape: 'shield', symbol: '▬' },

  // Majorettes (Triangle)
  { id: 'majorette', name: 'Majorettes / Baton', shortCode: 'MJ', category: 'majorettes', defaultColor: '#ec4899', shape: 'triangle', symbol: '★' },

  // Props Crew (Box)
  { id: 'props_crew', name: 'Props Crew / Stagehands', shortCode: 'PR', category: 'props_crew', defaultColor: '#64748b', shape: 'box', symbol: '◫' },

  // Leadership (Shield)
  { id: 'drum_major', name: 'Drum Major', shortCode: 'DM', category: 'leadership', defaultColor: '#38bdf8', shape: 'shield', symbol: '♛' },
];

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'ph-dlc-36',
    name: 'PH Drum & Lyre (DLC)',
    description: '36 performers — authentic Philippine school Drum & Lyre Corps with Bell Lyres, Bombos, Tri-Toms, Majorettes & Banner.',
    badge: '36 Players',
    venue: 'parade',
    counts: {
      drum_major: 1,
      parade_banner: 2,
      majorette: 4,
      bell_lyre: 12,
      snare: 6,
      tri_tom: 3,
      bombo: 3,
      cymbals: 2,
      cg_flag: 3,
    },
    props: [],
  },
  {
    id: 'small-guard',
    name: 'Small Drumline & Guard',
    description: '16 performers — ideal for indoor gym, street routines, or small ensembles.',
    badge: '16 Players',
    venue: 'gym',
    counts: {
      snare: 4,
      tenors: 2,
      bass_drum: 4,
      cg_flag: 4,
      props_crew: 2,
    },
    props: [
      { label: 'Center Backdrop', type: 'backdrop', x: 50, y: 10, width: 18, height: 3, rotation: 0, color: '#6366f1' },
    ],
  },
  {
    id: 'medium-band',
    name: 'Medium Marching Band',
    description: '48 performers — balanced brass, woodwinds, percussion, guard, majorettes & props.',
    badge: '48 Players',
    venue: 'football',
    counts: {
      drum_major: 1,
      trumpet: 8,
      mellophone: 4,
      trombone: 6,
      tuba: 3,
      flute: 5,
      clarinet: 5,
      alto_sax: 4,
      snare: 3,
      bass_drum: 3,
      cg_flag: 4,
      majorette: 2,
    },
    props: [
      { label: 'DM Podium', type: 'podium', x: 60, y: 60, width: 4, height: 4, rotation: 0, color: '#38bdf8' },
      { label: 'Left Arch', type: 'arch', x: 32, y: 18, width: 12, height: 3, rotation: 0, color: '#a855f7' },
      { label: 'Right Arch', type: 'arch', x: 88, y: 18, width: 12, height: 3, rotation: 0, color: '#a855f7' },
    ],
  },
  {
    id: 'large-band',
    name: 'Full Marching Band',
    description: '128 performers — stadium-scale drill stress test with full sections and props crew.',
    badge: '128 Players',
    venue: 'football',
    counts: {
      drum_major: 2,
      trumpet: 20,
      mellophone: 10,
      trombone: 12,
      baritone: 8,
      tuba: 8,
      flute: 12,
      clarinet: 14,
      alto_sax: 10,
      snare: 6,
      tenors: 4,
      bass_drum: 5,
      cymbals: 3,
      cg_flag: 8,
      majorette: 4,
      props_crew: 2,
    },
    props: [
      { label: 'Main Podium', type: 'podium', x: 60, y: 61, width: 5, height: 4, rotation: 0, color: '#38bdf8' },
      { label: 'Stage Backdrop', type: 'backdrop', x: 60, y: 10, width: 24, height: 3, rotation: 0, color: '#f59e0b' },
    ],
  },
  {
    id: 'empty-show',
    name: 'Blank Canvas',
    description: 'Start from zero and add your exact instruments and headcounts.',
    badge: '0 Players',
    venue: 'football',
    counts: {},
    props: [],
  },
];
