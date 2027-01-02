import type { InstrumentDefinition } from '../types/band';

export interface ParsedRosterRow {
  name: string;
  instrumentId: string;
  instrumentLabel: string;
  gender: 'male' | 'female';
}

/**
 * Matches free-text instrument names from Excel / Google Sheets / CSV
 * (e.g., "Trumpet", "Alto Sax", "Bell Lyre", "Bombo", "Color Guard", "Majorette")
 * to the closest Martsa! InstrumentDefinition.
 */
export function matchInstrumentFromText(
  raw: string,
  instruments: InstrumentDefinition[]
): InstrumentDefinition | null {
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ');
  if (!clean) return null;

  // Exact ID or exact Name match first
  const exact = instruments.find(
    (ins) =>
      ins.id.toLowerCase() === clean.replace(/\s+/g, '_') ||
      ins.name.toLowerCase() === clean ||
      ins.shortCode.toLowerCase() === clean
  );
  if (exact) return exact;

  // Common band & Philippine DLC aliases
  const aliasMap: Array<[RegExp, string]> = [
    [/trumpet|cornet|tp\b/, 'trumpet'],
    [/trombone|tb\b/, 'trombone'],
    [/tuba|sousaphone|bajo/, 'tuba'],
    [/mellophone|french horn|horn/, 'mellophone'],
    [/baritone|euphonium/, 'baritone'],
    [/flute|piccolo/, 'flute'],
    [/clarinet/, 'clarinet'],
    [/alto\s*sax|as\b/, 'alto_sax'],
    [/tenor\s*sax|ts\b/, 'tenor_sax'],
    [/snare/, 'snare'],
    [/bass\s*drum|bombo/, 'bass_drum'],
    [/quad|tenor\s*drum|tri[\s-]*tom|tom/, 'tenors'],
    [/cymbal|platillo/, 'cymbals'],
    [/lyre|glockenspiel|bell/, 'bell_lyre'],
    [/banner/, 'parade_banner'],
    [/drum\s*major|dm\b/, 'drum_major'],
    [/majorette|baton|twirl/, 'majorette'],
    [/guard|flag|rifle|sabre/, 'cg_flag'],
  ];

  for (const [re, targetId] of aliasMap) {
    if (re.test(clean)) {
      const found = instruments.find((i) => i.id === targetId || i.id.includes(targetId));
      if (found) return found;
    }
  }

  // Fallback substring match on instrument name
  return (
    instruments.find(
      (ins) => ins.name.toLowerCase().includes(clean) || clean.includes(ins.name.toLowerCase())
    ) ?? null
  );
}

/**
 * Parses pasted TSV (Excel/Google Sheets) or CSV text into structured student rows.
 * Supports headers ("Name, Instrument, Gender") or headerless 2-3 column rows.
 */
export function parseRosterSpreadsheetText(
  text: string,
  instruments: InstrumentDefinition[]
): { rows: ParsedRosterRow[]; skipped: number } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: ParsedRosterRow[] = [];
  let skipped = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const sep = line.includes('\t') ? '\t' : ',';
    const cols = line.split(sep).map((c) => c.trim().replace(/^["']|["']$/g, ''));
    if (cols.length < 2) {
      skipped++;
      continue;
    }

    // Skip header row if detected
    if (
      i === 0 &&
      /^(student|name|member|player)/i.test(cols[0]) &&
      /^(inst|section|part|role)/i.test(cols[1])
    ) {
      continue;
    }

    const name = cols[0];
    const inst = matchInstrumentFromText(cols[1], instruments);
    if (!name || !inst) {
      skipped++;
      continue;
    }
    const rawGender = (cols[2] ?? '').toLowerCase();
    const gender: 'male' | 'female' =
      rawGender.startsWith('f') || rawGender === 'girl' || rawGender === 'woman'
        ? 'female'
        : 'male';

    rows.push({
      name,
      instrumentId: inst.id,
      instrumentLabel: inst.name,
      gender,
    });
  }

  return { rows, skipped };
}
