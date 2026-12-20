import type { DrillPurpose, VenueMarkersConfig } from '../types/band';

export type MarkerPresetId = 'ph-dual' | 'standard' | 'court-grid' | 'minimal' | 'custom';

export const PURPOSE_META: Record<
  DrillPurpose,
  { label: string; desc: string; color: string }
> = {
  competition: {
    label: 'Competition',
    desc: 'Contest or showdown routine',
    color: '#ef4444',
  },
  parade: {
    label: 'Fiesta / Street Parade',
    desc: 'Parade & street-dance drill',
    color: '#f59e0b',
  },
  practice: {
    label: 'Practice / Fundamentals',
    desc: 'Warm-ups, basics & block drills',
    color: '#06b6d4',
  },
  halftime: {
    label: 'Halftime / Field Demo',
    desc: 'Sports halftime or field demo',
    color: '#10b981',
  },
  exhibition: {
    label: 'Exhibition / Event',
    desc: 'School showcase or special gig',
    color: '#8b5cf6',
  },
  draft: {
    label: 'Draft / Idea Sketch',
    desc: 'Experimental choreo sandbox',
    color: '#64748b',
  },
};

export const MARKER_PRESETS: Array<{
  id: MarkerPresetId;
  label: string;
  desc: string;
  patch: Partial<VenueMarkersConfig>;
}> = [
  {
    id: 'ph-dual',
    label: 'PH Dual-Color',
    desc: '10–50 + 15/25/35/45 + Side 0–45',
    patch: {
      showGrid: true,
      showNumbers: true,
      showMidMarkers: true,
      showSideMarkers: true,
      showHashes: true,
    },
  },
  {
    id: 'standard',
    label: 'Standard Yard',
    desc: '10–50 yard lines only',
    patch: {
      showGrid: true,
      showNumbers: true,
      showMidMarkers: false,
      showSideMarkers: false,
      showHashes: true,
    },
  },
  {
    id: 'court-grid',
    label: 'Court / Side Grid',
    desc: 'Side 0–45 + clean grid',
    patch: {
      showGrid: true,
      showNumbers: false,
      showMidMarkers: false,
      showSideMarkers: true,
      showHashes: false,
    },
  },
  {
    id: 'minimal',
    label: 'Blank / Minimal',
    desc: 'No numbers, pure stage',
    patch: {
      showGrid: true,
      showNumbers: false,
      showMidMarkers: false,
      showSideMarkers: false,
      showHashes: false,
    },
  },
  {
    id: 'custom',
    label: 'Custom Preference',
    desc: 'Pick your own markers & colors',
    patch: {},
  },
];

export function detectMarkerPreset(markers?: VenueMarkersConfig): MarkerPresetId {
  if (!markers) return 'ph-dual';
  if (markers.showMidMarkers) return 'ph-dual';
  if (markers.showNumbers && !markers.showMidMarkers) return 'standard';
  if (!markers.showNumbers && markers.showSideMarkers) return 'court-grid';
  return 'minimal';
}
