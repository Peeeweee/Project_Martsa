import type {
  DrillSet,
  FieldThemeId,
  InstrumentDefinition,
  Performer,
  PropObject,
  UniformColors,
  VenueConfig,
} from '../types/band';

export interface SharedShowPayload {
  v: 1;
  showName: string;
  venue: VenueConfig;
  fieldTheme: FieldThemeId;
  uniformColors: UniformColors;
  instruments: InstrumentDefinition[];
  performers: Performer[];
  props: PropObject[];
  sets: DrillSet[];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Strips heavy base64 avatar images so share links stay compact and fast */
export function buildSharedShowPayload(state: {
  showName: string;
  venue: VenueConfig;
  fieldTheme: FieldThemeId;
  uniformColors: UniformColors;
  instruments: InstrumentDefinition[];
  performers: Performer[];
  props: PropObject[];
  sets: DrillSet[];
}): SharedShowPayload {
  return {
    v: 1,
    showName: state.showName,
    venue: state.venue,
    fieldTheme: state.fieldTheme,
    uniformColors: state.uniformColors,
    instruments: state.instruments,
    performers: state.performers.map((p) => {
      const { avatarUrl: _omit, ...rest } = p;
      return rest;
    }),
    props: state.props,
    sets: state.sets,
  };
}

/**
 * Compresses a show payload into a URL-safe string using native browser gzip
 * (falls back to plain UTF-8 base64url on older browsers).
 */
export async function encodeShowToToken(payload: SharedShowPayload): Promise<string> {
  const json = JSON.stringify(payload);
  const rawBytes = new TextEncoder().encode(json);

  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('gzip');
      const writer = cs.writable.getWriter();
      writer.write(rawBytes);
      writer.close();
      const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
      return `gz.${bytesToBase64Url(compressed)}`;
    } catch {
      // fall through to uncompressed base64url
    }
  }
  return `raw.${bytesToBase64Url(rawBytes)}`;
}

export async function decodeShowFromToken(token: string): Promise<SharedShowPayload | null> {
  try {
    if (token.startsWith('gz.') && typeof DecompressionStream !== 'undefined') {
      const bytes = base64UrlToBytes(token.slice(3));
      const ds = new DecompressionStream('gzip');
      const writer = ds.writable.getWriter();
      writer.write(new Uint8Array(bytes));
      writer.close();
      const text = await new Response(ds.readable).text();
      const parsed = JSON.parse(text) as SharedShowPayload;
      return parsed && parsed.v === 1 && Array.isArray(parsed.performers) ? parsed : null;
    }
    if (token.startsWith('raw.')) {
      const bytes = base64UrlToBytes(token.slice(4));
      const text = new TextDecoder().decode(bytes);
      const parsed = JSON.parse(text) as SharedShowPayload;
      return parsed && parsed.v === 1 && Array.isArray(parsed.performers) ? parsed : null;
    }
    return null;
  } catch {
    return null;
  }
}

// === Optional Supabase Cloud Publishing ===

function getSupabaseEnv(): { url: string; key: string } | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const url = env?.VITE_SUPABASE_URL?.trim();
  const key = (env?.VITE_SUPABASE_PUBLISHABLE_KEY || env?.VITE_SUPABASE_ANON_KEY)?.trim();
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ''), key };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnv() !== null;
}

export async function publishShowToSupabase(
  payload: SharedShowPayload
): Promise<{ ok: true; cloudId: string } | { ok: false; error: string }> {
  const cfg = getSupabaseEnv();
  if (!cfg) {
    return { ok: false, error: 'Supabase is not configured in .env yet.' };
  }
  const shortId =
    Math.random().toString(36).slice(2, 6) + Date.now().toString(36).slice(-4);
  try {
    const res = await fetch(`${cfg.url}/rest/v1/shared_drills`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        id: shortId,
        show_name: payload.showName,
        payload,
      }),
    });
    if (!res.ok) {
      const msg = await res.text();
      return { ok: false, error: `Cloud upload failed (${res.status}): ${msg.slice(0, 120)}` };
    }
    return { ok: true, cloudId: shortId };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error publishing to cloud.',
    };
  }
}

export async function fetchShowFromSupabase(
  cloudId: string
): Promise<SharedShowPayload | null> {
  const cfg = getSupabaseEnv();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/shared_drills?id=eq.${encodeURIComponent(cloudId)}&select=payload`,
      {
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
        },
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ payload?: SharedShowPayload }>;
    const payload = rows[0]?.payload;
    return payload && payload.v === 1 && Array.isArray(payload.performers) ? payload : null;
  } catch {
    return null;
  }
}
