import { DEFAULT_INSTRUMENTS } from './instruments';
import { DEFAULT_VENUES } from './themes';
import {
  computeParadeFormation,
  DEFAULT_PARADE_SECTION_ORDER,
  PARADE_STREET_DIMENSIONS,
} from '../utils/paradeFormations';
import type {
  DrillSet,
  ParadeConfig,
  ParadeFormationId,
  Performer,
  VenueConfig,
} from '../types/band';

export interface ParadeExamplePreset {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  cadenceBpm: number;
  streetWidth: ParadeConfig['streetWidth'];
  filesWide: number;
  orderPreset: ParadeConfig['orderPreset'];
  audioUrl?: string;
  audioTitle?: string;
  judgesStand?: 'none' | 'right' | 'left';
  showCrosswalk?: boolean;
  leadVehicle?: 'none' | 'banner-jeep' | 'fiesta-float' | 'sound-truck';
  counts: Record<string, number>;
  segments: Array<{
    name: string;
    formation: ParadeFormationId;
    counts: number;
    holdSeconds: number;
    notes: string;
  }>;
}

export const PARADE_EXAMPLE_PRESETS: ParadeExamplePreset[] = [
  {
    id: 'happy-street-parade',
    title: 'Happy! Street Parade Showcase (With Music)',
    subtitle: '48 marchers · Full Band + Guard + Majorettes · 10 choreographed segments timed 1:1 to Happy (arr. Michael Brown, 2:10)',
    badge: '48p · 2:10 ♪',
    cadenceBpm: 128,
    streetWidth: 'boulevard',
    filesWide: 8,
    orderPreset: 'marching-band',
    audioUrl: '/audio/happy-michael-brown-parade.m4a',
    audioTitle: 'Happy — Pharrell Williams (arr. Michael Brown)',
    judgesStand: 'right',
    showCrosswalk: true,
    leadVehicle: 'banner-jeep',
    counts: {
      parade_banner: 2,
      drum_major: 1,
      majorette: 4,
      trumpet: 8,
      mellophone: 4,
      trombone: 6,
      tuba: 4,
      flute: 4,
      clarinet: 4,
      alto_sax: 3,
      snare: 3,
      tri_tom: 1,
      bombo: 2,
      cymbals: 2,
    },
    segments: [
      {
        name: 'Seg 1 · Intro Drum Groove & Block',
        formation: 'parade-block',
        counts: 16,
        holdSeconds: 8,
        notes: 'Crisp 8-file opening block on the intro drum groove — crisp 8-to-5 step-off!',
      },
      {
        name: 'Seg 2 · Verse 1 — Boulevard Spread',
        formation: 'street-spread',
        counts: 32,
        holdSeconds: 1,
        notes: 'Widen cleanly curb-to-curb as the brass melody enters on Verse 1.',
      },
      {
        name: 'Seg 3 · Pre-Chorus — Chevron Spearhead',
        formation: 'chevron-spearhead',
        counts: 24,
        holdSeconds: 1,
        notes: 'Arrowhead V-front builds energy straight into the first chorus!',
      },
      {
        name: 'Seg 4 · Chorus 1 — Clap-Along Ripple',
        formation: 'forward-ripple',
        counts: 32,
        holdSeconds: 1,
        notes: 'Because I’m Happy! Horns Up & Baton Twirl wave rippling front-to-back.',
      },
      {
        name: 'Seg 5 · Verse 2 — Split-Road Majorette Avenue',
        formation: 'split-avenue',
        counts: 32,
        holdSeconds: 1,
        notes: 'Band parts to both curbs while Majorettes & Banner spotlight down the center!',
      },
      {
        name: 'Seg 6 · Chorus 2 — Judges Stand Salute',
        formation: 'review-salute-right',
        counts: 32,
        holdSeconds: 1,
        notes: 'Eyes Right toward the Reviewing Stand — full brass projection & salute!',
      },
      {
        name: 'Seg 7 · Bridge — 90° Avenue Corner Turn',
        formation: 'corner-turn-right',
        counts: 24,
        holdSeconds: 1,
        notes: 'Smooth 90° street wheel turn during the clap bridge — inside file half-steps.',
      },
      {
        name: 'Seg 8 · Drum Break — Tight Parade Block',
        formation: 'parade-block',
        counts: 24,
        holdSeconds: 1,
        notes: 'Lock back into a razor-sharp 8-file block for the percussion breakdown.',
      },
      {
        name: 'Seg 9 · Final Chorus — Full Fiesta Ripple',
        formation: 'forward-ripple',
        counts: 32,
        holdSeconds: 1,
        notes: 'Maximum crowd energy! Cascading Horns Up & high baton tosses down the boulevard.',
      },
      {
        name: 'Seg 10 · Finale Hit — Grandstand Hold',
        formation: 'review-salute-right',
        counts: 8,
        holdSeconds: 2,
        notes: 'Final brass hit & Reviewing Stand salute hold on the button!',
      },
    ],
  },
  {
    id: 'sinulog-fiesta-dlc',
    title: 'Sinulog Grand Fiesta Parade (PH DLC)',
    subtitle: '36 marchers · Bell Lyres, Tri-Toms, Bombos, Majorettes & Flags · 5 low-fatigue street moves',
    badge: '36p · 124 BPM',
    cadenceBpm: 124,
    streetWidth: 'standard',
    filesWide: 6,
    orderPreset: 'ph-dlc',
    counts: {
      parade_banner: 2,
      drum_major: 1,
      majorette: 4,
      bell_lyre: 12,
      snare: 6,
      tri_tom: 3,
      bombo: 3,
      cymbals: 2,
      cg_flag: 3,
    },
    segments: [
      {
        name: 'Seg 1 · Assembly Parade Block',
        formation: 'parade-block',
        counts: 16,
        holdSeconds: 2,
        notes: 'Dress right, steady 8-to-5 cadence down the main avenue.',
      },
      {
        name: 'Seg 2 · Crowd Street Spread',
        formation: 'street-spread',
        counts: 16,
        holdSeconds: 2,
        notes: 'Widen smoothly curb-to-curb approaching the crowd barrier.',
      },
      {
        name: 'Seg 3 · Split-Road Majorette Avenue',
        formation: 'split-avenue',
        counts: 24,
        holdSeconds: 2,
        notes: 'Band parts cleanly to curbs; Majorettes & Banner twirl down center.',
      },
      {
        name: 'Seg 4 · Grandstand Salute (Eyes Right)',
        formation: 'review-salute-right',
        counts: 16,
        holdSeconds: 2,
        notes: 'Eyes Right toward Judges’ Stand — Lyres up & Flag Toss on cue!',
      },
      {
        name: 'Seg 5 · 90° Fiesta Corner Turn (Left)',
        formation: 'corner-turn-left',
        counts: 24,
        holdSeconds: 2,
        notes: 'Inside file half-steps; outside file swings smoothly around corner.',
      },
    ],
  },
  {
    id: 'civic-independence-band',
    title: 'Civic Independence Street March (Full Band)',
    subtitle: '48 marchers · Full Brass, Woodwinds, Percussion & Guard · Grand Boulevard',
    badge: '48p · 120 BPM',
    cadenceBpm: 120,
    streetWidth: 'boulevard',
    filesWide: 8,
    orderPreset: 'marching-band',
    counts: {
      parade_banner: 2,
      drum_major: 1,
      cg_flag: 6,
      majorette: 2,
      trumpet: 10,
      mellophone: 4,
      trombone: 6,
      tuba: 3,
      flute: 4,
      clarinet: 4,
      snare: 3,
      bass_drum: 3,
    },
    segments: [
      {
        name: 'Seg 1 · Grand Boulevard Block',
        formation: 'parade-block',
        counts: 16,
        holdSeconds: 2,
        notes: '8-file civic parade block at comfortable 120 BPM.',
      },
      {
        name: 'Seg 2 · Chevron Spearhead',
        formation: 'chevron-spearhead',
        counts: 16,
        holdSeconds: 2,
        notes: 'Taper front ranks into a crisp V approaching the city hall stand.',
      },
      {
        name: 'Seg 3 · Reviewing Stand Salute',
        formation: 'review-salute-right',
        counts: 16,
        holdSeconds: 2,
        notes: 'Horns Up + Eyes Right past the reviewing stand.',
      },
      {
        name: 'Seg 4 · Forward Ripple Fanfare',
        formation: 'forward-ripple',
        counts: 24,
        holdSeconds: 2,
        notes: 'Front-to-back Horns Up & Flag Ripple wave — zero sprinting!',
      },
      {
        name: 'Seg 5 · 90° Avenue Corner Turn (Right)',
        formation: 'corner-turn-right',
        counts: 24,
        holdSeconds: 2,
        notes: 'Crisp right wheel turn onto the finish avenue.',
      },
    ],
  },
  {
    id: 'town-fiesta-relaxed',
    title: 'Town Fiesta Relaxed Street Parade',
    subtitle: '24 marchers · Narrow 2-Lane Town Street · Ultra-low-fatigue 116 BPM',
    badge: '24p · 116 BPM',
    cadenceBpm: 116,
    streetWidth: 'narrow',
    filesWide: 4,
    orderPreset: 'ph-dlc',
    counts: {
      parade_banner: 1,
      drum_major: 1,
      majorette: 2,
      bell_lyre: 8,
      snare: 4,
      tri_tom: 2,
      bombo: 2,
      cg_flag: 4,
    },
    segments: [
      {
        name: 'Seg 1 · 4-File Town Block',
        formation: 'parade-block',
        counts: 16,
        holdSeconds: 2,
        notes: 'Relaxed 116 BPM cadence built for long town fiesta routes.',
      },
      {
        name: 'Seg 2 · Curb-to-Curb Spread',
        formation: 'street-spread',
        counts: 16,
        holdSeconds: 2,
        notes: 'Gentle 2-step spread along the narrow street.',
      },
      {
        name: 'Seg 3 · Forward Crowd Ripple',
        formation: 'forward-ripple',
        counts: 16,
        holdSeconds: 2,
        notes: 'High-energy crowd ripple without exhausting the corps.',
      },
      {
        name: 'Seg 4 · Return to Parade Block',
        formation: 'parade-block',
        counts: 16,
        holdSeconds: 2,
        notes: 'Settle back into clean 4-file march.',
      },
    ],
  },
];

export function buildParadeExampleDrill(presetId: string): {
  showName: string;
  venue: VenueConfig;
  paradeConfig: ParadeConfig;
  performers: Performer[];
  sets: DrillSet[];
  audioUrl?: string;
  audioTitle?: string;
} {
  const preset =
    PARADE_EXAMPLE_PRESETS.find((p) => p.id === presetId) ?? PARADE_EXAMPLE_PRESETS[0];
  const instMap = new Map(DEFAULT_INSTRUMENTS.map((i) => [i.id, i]));
  const street = PARADE_STREET_DIMENSIONS[preset.streetWidth];

  const venue: VenueConfig = {
    ...DEFAULT_VENUES.parade,
    width: street.width,
    height: street.height,
  };

  const paradeConfig: ParadeConfig = {
    streetWidth: preset.streetWidth,
    filesWide: preset.filesWide,
    rankSpacing: 'normal',
    cadenceBpm: preset.cadenceBpm,
    orderPreset: preset.orderPreset,
    sectionOrder: [...DEFAULT_PARADE_SECTION_ORDER[preset.orderPreset]],
    judgesStand: preset.judgesStand ?? 'none',
    showCrosswalk: Boolean(preset.showCrosswalk),
    leadVehicle: preset.leadVehicle ?? 'none',
  };

  const basePerformers: Performer[] = [];
  for (const [instId, count] of Object.entries(preset.counts)) {
    const inst = instMap.get(instId);
    const shortCode = inst?.shortCode ?? 'P';
    for (let i = 1; i <= count; i++) {
      basePerformers.push({
        id: `parade_${instId}_${i}`,
        code: `${shortCode}-${i}`,
        name: '',
        instrumentId: instId,
        gender: inst?.category === 'majorettes' || inst?.category === 'colorguard' ? 'female' : 'male',
        x: street.width / 2,
        y: street.height / 2,
        facingAngle: 0,
        elevation: 0,
      });
    }
  }

  const sets: DrillSet[] = preset.segments.map((seg, idx) => {
    const moves = computeParadeFormation(
      seg.formation,
      basePerformers,
      instMap,
      venue,
      paradeConfig
    );
    const dur = Number(((seg.counts / preset.cadenceBpm) * 60).toFixed(1));
    return {
      id: `parade_seg_${idx + 1}`,
      name: seg.name,
      durationSeconds: dur,
      counts: seg.counts,
      bpm: preset.cadenceBpm,
      holdSeconds: seg.holdSeconds,
      transitionStyle: seg.formation.startsWith('corner-turn') ? 'arc' : 'straight',
      notes: seg.notes,
      performers: moves.map((m) => ({
        id: m.id,
        x: m.x,
        y: m.y,
        facingAngle: m.facingAngle,
        action: m.currentAction,
      })),
      props: [],
    };
  });

  // Initialize active performers to Segment 1 positions
  const seg1Map = new Map(sets[0].performers.map((p) => [p.id, p]));
  const performers = basePerformers.map((p) => {
    const s1 = seg1Map.get(p.id);
    return s1
      ? { ...p, x: s1.x, y: s1.y, facingAngle: s1.facingAngle, currentAction: s1.action }
      : p;
  });

  return {
    showName: preset.title,
    venue,
    paradeConfig,
    performers,
    sets,
    audioUrl: preset.audioUrl,
    audioTitle: preset.audioTitle,
  };
}
