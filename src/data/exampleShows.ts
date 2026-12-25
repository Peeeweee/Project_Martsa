import { DEFAULT_INSTRUMENTS } from '../data/instruments';
import { DEFAULT_VENUES } from '../data/themes';
import { computeFormationPreset, type FormationPresetId } from '../utils/formations';
import type {
  DrillPurpose,
  DrillSet,
  FieldThemeId,
  Performer,
  TransitionStyle,
  VenueConfig,
} from '../types/band';

export interface ExampleShowPreset {
  id: string;
  title: string;
  bandName: string;
  subtitle: string;
  durationBadge: string;
  playerBadge: string;
  purpose: DrillPurpose;
  venueType: VenueConfig['type'];
  fieldTheme: FieldThemeId;
  countsMap: Record<string, number>;
  /** When true, uses the custom Persis Overture musical script + auto-loads synced rehearsal backing track */
  hasPersisMusic?: boolean;
}

export const TEN_MIN_SHOW_PRESETS: ExampleShowPreset[] = [
  {
    id: 'demo-persis-showdown-10m',
    title: 'Persis — Championship Showdown (With Music)',
    bandName: 'Philippine Championship Marching Band',
    subtitle: 'Choreographed to Persis Overture (138 BPM Journey · Persian Dance · 92 BPM Love Theme · 142 BPM Chase · Grand Finale) + Synced Audio Track',
    durationBadge: '10:00 · 34 Sets · ♪ Audio',
    playerBadge: '96 Players + Pit',
    purpose: 'competition',
    venueType: 'football',
    fieldTheme: 'turf-green',
    hasPersisMusic: true,
    countsMap: {
      drum_major: 2,
      trumpet: 16,
      mellophone: 6,
      trombone: 10,
      baritone: 6,
      tuba: 6,
      flute: 10,
      clarinet: 10,
      alto_sax: 6,
      snare: 6,
      tenor: 3,
      bass_drum: 4,
      cymbals: 3,
      color_guard: 8,
      majorette: 4,
      marimba: 2,
      table_lyre: 2,
      drumset: 1,
    },
  },
  {
    id: 'demo-full-marching-10m',
    title: 'Grand Championship 10-Min Showdown',
    bandName: 'Philippine Grand Marching Band',
    subtitle: 'Full Brass, Woodwinds, Battery, Color Guard, Majorettes & Stationary Front Pit',
    durationBadge: '10:00 · 34 Sets',
    playerBadge: '132 Players + Pit',
    purpose: 'competition',
    venueType: 'football',
    fieldTheme: 'turf-green',
    countsMap: {
      drum_major: 2,
      trumpet: 20,
      mellophone: 8,
      trombone: 12,
      baritone: 8,
      tuba: 8,
      flute: 12,
      clarinet: 12,
      alto_sax: 10,
      snare: 8,
      tenor: 4,
      bass_drum: 5,
      cymbals: 4,
      color_guard: 10,
      majorette: 4,
      marimba: 2,
      table_lyre: 2,
      drumset: 1,
    },
  },
  {
    id: 'demo-ph-dlc-10m',
    title: 'Sinulog & Musikahan 10-Min DLC Showdown',
    bandName: 'Cebu Heritage Drum & Lyre Corps',
    subtitle: 'Bell Lyres, Snare, Tri-Tom, Bombo, Color Guard, Majorettes & Marimba/Table Lyre Pit',
    durationBadge: '10:00 · 34 Sets',
    playerBadge: '46 Players + Pit',
    purpose: 'competition',
    venueType: 'football',
    fieldTheme: 'turf-green',
    countsMap: {
      drum_major: 1,
      bell_lyre: 14,
      snare: 6,
      tri_tom: 4,
      bombo: 4,
      cymbals: 3,
      color_guard: 6,
      majorette: 4,
      marimba: 2,
      table_lyre: 2,
    },
  },
  {
    id: 'demo-medium-band-10m',
    title: 'Festival Halftime 10-Min Showcase',
    bandName: 'Metro Collegiate Marching Band',
    subtitle: 'Balanced 50-piece Marching Band with Brass, Winds, Drumline & Guard',
    durationBadge: '10:00 · 34 Sets',
    playerBadge: '50 Players',
    purpose: 'halftime',
    venueType: 'football',
    fieldTheme: 'turf-green',
    countsMap: {
      drum_major: 1,
      trumpet: 10,
      trombone: 6,
      tuba: 4,
      clarinet: 6,
      alto_sax: 6,
      snare: 5,
      tenor: 2,
      bass_drum: 4,
      color_guard: 6,
    },
  },
];

interface ActStepSpec {
  name: string;
  shape:
    | 'opening'
    | 'block'
    | 'wedge'
    | 'arc'
    | 'diamond'
    | 'circle'
    | 'diagonal'
    | 'line'
    | 'star'
    | 'heart'
    | 'spiral'
    | 'xcross'
    | 'crown'
    | 'crescent'
    | 'infinity';
  counts: number;
  bpm: number;
  holdSeconds: number;
  style: TransitionStyle;
  notes: string;
  action?: string;
}

// 34 executable Sets totaling ~600 seconds (10:00 exact full competition showdown!)
const TEN_MINUTE_SCRIPT: ActStepSpec[] = [
  { name: 'Set 1 · Opening', shape: 'opening', counts: 16, bpm: 120, holdSeconds: 6, style: 'straight', notes: 'Act I: Entrance & Opening Fanfare' },
  { name: 'Set 2 · Fanfare Block', shape: 'block', counts: 24, bpm: 120, holdSeconds: 4, style: 'systematic', notes: 'Crisp 90-degree step into Brass Fanfare Block', action: 'Horns Up' },
  { name: 'Set 3 · Attack Wedge', shape: 'wedge', counts: 32, bpm: 128, holdSeconds: 4, style: 'straight', notes: 'Aggressive forward V-Wedge hit' },
  { name: 'Set 4 · Fan Arc', shape: 'arc', counts: 24, bpm: 128, holdSeconds: 5, style: 'arc', notes: 'Sweep out into full concert arc' },
  { name: 'Set 5 · Center Diamond', shape: 'diamond', counts: 32, bpm: 128, holdSeconds: 4, style: 'straight', notes: 'Compress into tight center diamond', action: 'Flag Toss' },
  { name: 'Set 6 · Grand Circle', shape: 'circle', counts: 32, bpm: 128, holdSeconds: 4, style: 'pinwheel', notes: 'Rotating circle surround' },
  { name: 'Set 7 · Slash Diagonal', shape: 'diagonal', counts: 24, bpm: 132, holdSeconds: 4, style: 'ripple', notes: 'Ripple peel across the 50-yard line' },
  { name: 'Set 8 · Front Push', shape: 'line', counts: 32, bpm: 132, holdSeconds: 5, style: 'straight', notes: 'Act I Climax — Company Front Push!', action: 'Horns Up' },
  { name: 'Set 9 · Spiral Coil', shape: 'spiral', counts: 32, bpm: 124, holdSeconds: 4, style: 'snake', notes: 'Act II: Drumline & Lyre Feature — Snake Coil' },
  { name: 'Set 10 · X-Cross Split', shape: 'xcross', counts: 24, bpm: 132, holdSeconds: 4, style: 'systematic', notes: 'High-velocity X-Cross intersection' },
  { name: 'Set 11 · Crown Crest', shape: 'crown', counts: 32, bpm: 132, holdSeconds: 5, style: 'arc', notes: 'Royal Crown percussion showcase', action: 'Drum Feature' },
  { name: 'Set 12 · Infinity Loop', shape: 'infinity', counts: 32, bpm: 132, holdSeconds: 4, style: 'snake', notes: 'Continuous figure-8 weave' },
  { name: 'Set 13 · Wedge Re-Attack', shape: 'wedge', counts: 24, bpm: 136, holdSeconds: 4, style: 'straight', notes: 'Fast tempo shift into narrow wedge' },
  { name: 'Set 14 · Pinwheel Star', shape: 'star', counts: 32, bpm: 136, holdSeconds: 5, style: 'pinwheel', notes: 'Act II Peak — 5-Point Star Spin!', action: 'Flag Toss' },
  { name: 'Set 15 · Ballad Crescent', shape: 'crescent', counts: 32, bpm: 96, holdSeconds: 6, style: 'arc', notes: 'Act III: Slow Ballad — Open Crescent Moon' },
  { name: 'Set 16 · Lyrical Heart', shape: 'heart', counts: 32, bpm: 96, holdSeconds: 6, style: 'arc', notes: 'Soloist feature inside Heart formation' },
  { name: 'Set 17 · Ballad Arc', shape: 'arc', counts: 24, bpm: 100, holdSeconds: 6, style: 'straight', notes: 'Full ensemble warm ballad swell', action: 'Horns Up' },
  { name: 'Set 18 · Reflective Circle', shape: 'circle', counts: 32, bpm: 104, holdSeconds: 5, style: 'ripple', notes: 'Soft ripple into center circle' },
  { name: 'Set 19 · Ballad Resolution', shape: 'diamond', counts: 24, bpm: 104, holdSeconds: 5, style: 'arc', notes: 'Resolve ballad chord in open diamond' },
  { name: 'Set 20 · Perc Break Block', shape: 'block', counts: 24, bpm: 136, holdSeconds: 4, style: 'systematic', notes: 'Act IV: Percussion & Guard Showdown', action: 'Drum Feature' },
  { name: 'Set 21 · Guard Showcase X', shape: 'xcross', counts: 32, bpm: 136, holdSeconds: 4, style: 'straight', notes: 'Color Guard & Majorettes center spotlight', action: 'Flag Toss' },
  { name: 'Set 22 · Diagonal Chase', shape: 'diagonal', counts: 24, bpm: 138, holdSeconds: 3, style: 'snake', notes: 'High-energy diagonal follow wave' },
  { name: 'Set 23 · Tight Spiral', shape: 'spiral', counts: 32, bpm: 138, holdSeconds: 4, style: 'pinwheel', notes: 'Coiling spiral build-up' },
  { name: 'Set 24 · Double Infinity', shape: 'infinity', counts: 32, bpm: 138, holdSeconds: 4, style: 'snake', notes: 'Interlocking infinity pass-through' },
  { name: 'Set 25 · Crown Fanfare', shape: 'crown', counts: 24, bpm: 132, holdSeconds: 4, style: 'straight', notes: 'Act V: Finale Build — Majestic Crown' },
  { name: 'Set 26 · Crescent Sweep', shape: 'crescent', counts: 32, bpm: 132, holdSeconds: 4, style: 'arc', notes: 'Sweeping brass crescent' },
  { name: 'Set 27 · Diamond Lock', shape: 'diamond', counts: 24, bpm: 136, holdSeconds: 4, style: 'systematic', notes: 'Precision 90-degree lock into Diamond' },
  { name: 'Set 28 · Power Wedge', shape: 'wedge', counts: 32, bpm: 136, holdSeconds: 4, style: 'straight', notes: 'Drive forward toward the press box', action: 'Horns Up' },
  { name: 'Set 29 · Star Burst', shape: 'star', counts: 32, bpm: 140, holdSeconds: 4, style: 'ripple', notes: 'Explosive ripple into 5-Point Star' },
  { name: 'Set 30 · Finale Circle', shape: 'circle', counts: 24, bpm: 140, holdSeconds: 4, style: 'pinwheel', notes: 'High-tempo pinwheel rotation' },
  { name: 'Set 31 · Pre-Finale Arc', shape: 'arc', counts: 24, bpm: 136, holdSeconds: 4, style: 'arc', notes: 'Open full-field concert arc for final tag' },
  { name: 'Set 32 · Company Front', shape: 'line', counts: 32, bpm: 132, holdSeconds: 5, style: 'straight', notes: 'All-band Company Front charge!', action: 'Horns Up' },
  { name: 'Set 33 · Victory Star', shape: 'star', counts: 32, bpm: 128, holdSeconds: 5, style: 'arc', notes: 'Championship Victory Star tableau', action: 'Flag Toss' },
  { name: 'Set 34 · Grand Finale Halt', shape: 'crown', counts: 24, bpm: 120, holdSeconds: 8, style: 'straight', notes: 'Final Chord, Salute & Show Halt!', action: 'Final Salute!' },
];

// Dedicated 34-Set Musical Showdown timed to James L. Hosay's "Persis" (Overture for Concert Band)
// Acts: I. The Journey (138 BPM) -> II. Persian Dance (132 BPM) -> III. Love Theme Ballad (92 BPM) -> IV. The Escape & Chase (142 BPM) -> V. Grand Persepolis Finale
const PERSIS_SHOWDOWN_SCRIPT: ActStepSpec[] = [
  { name: 'Set 1 · Persepolis Gate', shape: 'opening', counts: 16, bpm: 138, holdSeconds: 5, style: 'straight', notes: 'Act I: Mysterious low drone & exotic opening fanfare' },
  { name: 'Set 2 · Desert Mirage', shape: 'crescent', counts: 24, bpm: 138, holdSeconds: 4, style: 'arc', notes: 'Brass entrance — sweeping Persian Crescent', action: 'Horns Up' },
  { name: 'Set 3 · Driving Journey', shape: 'wedge', counts: 32, bpm: 138, holdSeconds: 3, style: 'straight', notes: 'Allegro con moto — driving forward V-Wedge' },
  { name: 'Set 4 · Ancient Pillars', shape: 'block', counts: 24, bpm: 138, holdSeconds: 4, style: 'systematic', notes: 'Crisp 90-degree lock into temple columns' },
  { name: 'Set 5 · Sandstorm Coil', shape: 'spiral', counts: 32, bpm: 138, holdSeconds: 3, style: 'snake', notes: 'Coiling snake spiral on woodwind runs', action: 'Flag Toss' },
  { name: 'Set 6 · Royal Archway', shape: 'arc', counts: 24, bpm: 138, holdSeconds: 4, style: 'arc', notes: 'Full brass & wind concert arch' },
  { name: 'Set 7 · Citadel Diamond', shape: 'diamond', counts: 32, bpm: 138, holdSeconds: 4, style: 'straight', notes: 'Act I Climax — Percussion & Brass impact!', action: 'Horns Up' },
  { name: 'Set 8 · Bazaar Dance', shape: 'circle', counts: 32, bpm: 132, holdSeconds: 4, style: 'pinwheel', notes: 'Act II: Energetic Persian Dance — rotating circle' },
  { name: 'Set 9 · Tambourine Weave', shape: 'infinity', counts: 32, bpm: 132, holdSeconds: 3, style: 'snake', notes: 'Figure-8 weave on tambourine & woodwind motif' },
  { name: 'Set 10 · Flute Ripple', shape: 'diagonal', counts: 24, bpm: 134, holdSeconds: 4, style: 'ripple', notes: 'Diagonal ripple peel across the 50-yard line' },
  { name: 'Set 11 · Palace Courtyard', shape: 'star', counts: 32, bpm: 134, holdSeconds: 4, style: 'pinwheel', notes: '5-Point Star dance spin!', action: 'Flag Toss' },
  { name: 'Set 12 · Drumline Ritual', shape: 'xcross', counts: 24, bpm: 136, holdSeconds: 4, style: 'systematic', notes: 'Battery & tom-tom feature in center X-Cross', action: 'Drum Feature' },
  { name: 'Set 13 · Festival Crown', shape: 'crown', counts: 32, bpm: 136, holdSeconds: 4, style: 'arc', notes: 'Act II Peak — Full ensemble dance flourish' },
  { name: 'Set 14 · Twilight Transition', shape: 'arc', counts: 24, bpm: 112, holdSeconds: 5, style: 'arc', notes: 'Ritardando into the lyrical night scene' },
  { name: 'Set 15 · The Encounter', shape: 'crescent', counts: 32, bpm: 92, holdSeconds: 6, style: 'arc', notes: 'Act III: Love Theme — Oboe/Flute solo inside Crescent Moon' },
  { name: 'Set 16 · Persian Heart', shape: 'heart', counts: 32, bpm: 92, holdSeconds: 6, style: 'arc', notes: 'Expressivo ballad — iconic Heart tableau', action: 'Horns Up' },
  { name: 'Set 17 · Warm Embrace', shape: 'circle', counts: 24, bpm: 94, holdSeconds: 6, style: 'ripple', notes: 'Gentle ripple swell on full brass chord' },
  { name: 'Set 18 · Ballad Soar', shape: 'arc', counts: 32, bpm: 96, holdSeconds: 6, style: 'straight', notes: 'Emotional ballad climax toward press box', action: 'Flag Toss' },
  { name: 'Set 19 · Quiet Resolve', shape: 'diamond', counts: 24, bpm: 90, holdSeconds: 5, style: 'arc', notes: 'Soft decrescendo before the alarm sounds' },
  { name: 'Set 20 · Alarm & Ambush', shape: 'block', counts: 16, bpm: 140, holdSeconds: 3, style: 'systematic', notes: 'Act IV: Sudden Agitato explosion — Forbidden Escape!', action: 'Drum Feature' },
  { name: 'Set 21 · Guard Pursuit', shape: 'xcross', counts: 32, bpm: 142, holdSeconds: 3, style: 'straight', notes: 'High-speed X-Cross chase through the palace' },
  { name: 'Set 22 · Alleyway Sprint', shape: 'diagonal', counts: 24, bpm: 142, holdSeconds: 3, style: 'snake', notes: 'Fast diagonal follow wave across the field' },
  { name: 'Set 23 · Whirlwind Chase', shape: 'spiral', counts: 32, bpm: 144, holdSeconds: 3, style: 'pinwheel', notes: 'Peak chase tempo (144 BPM) — tight rotating spiral' },
  { name: 'Set 24 · Double Cross', shape: 'infinity', counts: 32, bpm: 144, holdSeconds: 3, style: 'snake', notes: 'Interlocking infinity pass-through', action: 'Flag Toss' },
  { name: 'Set 25 · Chariot Wedge', shape: 'wedge', counts: 24, bpm: 142, holdSeconds: 4, style: 'straight', notes: 'Aggressive wedge charge breaking free!' },
  { name: 'Set 26 · Percussion Impact', shape: 'diamond', counts: 32, bpm: 140, holdSeconds: 4, style: 'systematic', notes: 'Act IV Climax — Battery & Pit showdown hit', action: 'Drum Feature' },
  { name: 'Set 27 · Return to Portal', shape: 'star', counts: 32, bpm: 138, holdSeconds: 4, style: 'ripple', notes: 'Explosive ripple into 5-Point Star' },
  { name: 'Set 28 · Maestoso Theme', shape: 'crown', counts: 24, bpm: 132, holdSeconds: 4, style: 'straight', notes: 'Act V: Grand Finale — Heroic Persian Crown', action: 'Horns Up' },
  { name: 'Set 29 · Golden Crescent', shape: 'crescent', counts: 32, bpm: 134, holdSeconds: 4, style: 'arc', notes: 'Sweeping brass & color guard crescent' },
  { name: 'Set 30 · Triumph Pinwheel', shape: 'circle', counts: 24, bpm: 136, holdSeconds: 4, style: 'pinwheel', notes: 'Rotating triumph circle merging all themes' },
  { name: 'Set 31 · Pre-Finale Arc', shape: 'arc', counts: 24, bpm: 132, holdSeconds: 4, style: 'arc', notes: 'Wide concert arc setting up the final push' },
  { name: 'Set 32 · Company Front Push', shape: 'line', counts: 32, bpm: 128, holdSeconds: 5, style: 'straight', notes: 'Full-band Company Front charge to the front sideline!', action: 'Horns Up' },
  { name: 'Set 33 · Persepolis Star', shape: 'star', counts: 32, bpm: 124, holdSeconds: 5, style: 'arc', notes: 'Grand Finale Victory Star with full guard toss', action: 'Flag Toss' },
  { name: 'Set 34 · Grand Finale Halt', shape: 'crown', counts: 24, bpm: 120, holdSeconds: 8, style: 'straight', notes: 'Final Maestoso Chord, Salute & Show Halt!', action: 'Final Salute!' },
];

/**
 * Generates a complete, ready-to-run ~10-minute (34-Set) example drill
 * for any of the 4 band presets (including stationary Front Pit placement!).
 */
export function buildTenMinuteExampleShow(presetId: string): {
  preset: ExampleShowPreset;
  venue: VenueConfig;
  performers: Performer[];
  sets: DrillSet[];
} {
  const preset =
    TEN_MIN_SHOW_PRESETS.find((p) => p.id === presetId) ?? TEN_MIN_SHOW_PRESETS[0];

  const hasPit =
    (preset.countsMap.marimba ?? 0) > 0 ||
    (preset.countsMap.table_lyre ?? 0) > 0 ||
    (preset.countsMap.drumset ?? 0) > 0;

  const baseVenue = DEFAULT_VENUES[preset.venueType];
  const venue: VenueConfig = {
    ...baseVenue,
    markers: { ...baseVenue.markers },
    extraSpace: hasPit
      ? { front: 12, back: 8, left: 0, right: 0 }
      : { front: 0, back: 0, left: 0, right: 0 },
  };

  const instMap = new Map(DEFAULT_INSTRUMENTS.map((i) => [i.id, i]));
  const rawPerformers: Performer[] = [];
  let counter = 1;

  for (const [instId, count] of Object.entries(preset.countsMap)) {
    const inst = instMap.get(instId);
    if (!inst || count <= 0) continue;
    for (let i = 1; i <= count; i++) {
      rawPerformers.push({
        id: `demo_${preset.id}_${counter++}`,
        code: `${inst.symbol}-${i}`,
        name: '',
        instrumentId: inst.id,
        gender: inst.category === 'majorettes' ? 'female' : undefined,
        x: venue.width / 2,
        y: venue.height / 2,
        facingAngle: Math.PI / 2,
        elevation: 0,
        isStationary: Boolean(inst.isStationary),
        stationaryZone: inst.defaultStationaryZone,
      });
    }
  }

  // Place opening formation (Parade Block for street parade, Concert Block for field) + neat Front Pit / Back Drumset staging
  const stationary = rawPerformers.filter((p) => p.isStationary);
  const mobileBase = rawPerformers.filter((p) => !p.isStationary);

  const openMobile = computeFormationPreset('block', mobileBase, venue);
  const openMap = new Map(openMobile.map((u) => [u.id, u]));
  for (const p of mobileBase) {
    const u = openMap.get(p.id);
    if (u) {
      p.x = u.x;
      p.y = u.y;
      if (u.facingAngle !== undefined) p.facingAngle = u.facingAngle;
    }
  }
  const openingPerformers = [...mobileBase, ...stationary];

  // Position stationary pit neatly in front pit apron (and drumset at back)
  const frontPit = stationary.filter((p) => p.stationaryZone !== 'back');
  const backPit = stationary.filter((p) => p.stationaryZone === 'back');
  frontPit.forEach((p, idx) => {
    p.x = Number((venue.width / 2 + (idx - (frontPit.length - 1) / 2) * 6.0).toFixed(2));
    p.y = Number((venue.height + 5.5).toFixed(2));
    p.facingAngle = Math.PI / 2;
  });
  backPit.forEach((p, idx) => {
    p.x = Number((venue.width / 2 + (idx - (backPit.length - 1) / 2) * 6.0).toFixed(2));
    p.y = Number((-4.5).toFixed(2));
    p.facingAngle = Math.PI / 2;
  });

  const shapeToPresetId: Record<Exclude<ActStepSpec['shape'], 'opening'>, FormationPresetId> = {
    block: 'block',
    wedge: 'v-shape',
    arc: 'arc',
    diamond: 'diamond',
    circle: 'circle',
    diagonal: 'diagonal',
    line: 'company-front',
    star: 'star',
    heart: 'heart',
    spiral: 'spiral',
    xcross: 'x-cross',
    crown: 'crown',
    crescent: 'crescent',
    infinity: 'infinity',
  };

  const computeMobileShape = (shape: ActStepSpec['shape']) => {
    if (shape === 'opening') {
      return mobileBase.map((p) => ({ id: p.id, x: p.x, y: p.y, facingAngle: p.facingAngle }));
    }
    return computeFormationPreset(shapeToPresetId[shape], mobileBase, venue);
  };

  const activeScript = preset.hasPersisMusic ? PERSIS_SHOWDOWN_SCRIPT : TEN_MINUTE_SCRIPT;

  const sets: DrillSet[] = activeScript.map((step, idx) => {
    const mobilePos = computeMobileShape(step.shape);
    const posMap = new Map(mobilePos.map((u) => [u.id, u]));
    const durationSeconds = Number(((step.counts / step.bpm) * 60).toFixed(1));

    return {
      id: idx === 0 ? 'set_opening' : `demo_set_${idx + 1}`,
      name: step.name,
      counts: step.counts,
      bpm: step.bpm,
      durationSeconds,
      holdSeconds: step.holdSeconds,
      transitionStyle: step.style,
      notes: step.notes,
      performers: openingPerformers.map((p) => {
        const u = posMap.get(p.id);
        return {
          id: p.id,
          x: u ? u.x : p.x,
          y: u ? u.y : p.y,
          facingAngle: u?.facingAngle ?? p.facingAngle,
          action: !p.isStationary ? step.action : undefined,
        };
      }),
      props: [],
    };
  });

  return {
    preset,
    venue,
    performers: openingPerformers,
    sets,
  };
}
