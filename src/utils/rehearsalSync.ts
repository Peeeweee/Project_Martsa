/**
 * Live Student QR Check-In & Set Mastery Sync Service (Supabase + BroadcastChannel + localStorage).
 * - Students on mobile phones (`04 Player POV`) tap "I'm Here" / "Mark Practiced".
 * - Saves instantly to localStorage, broadcasts across local tabs, AND upserts to Supabase
 *   `public.rehearsal_checkins` when configured so the Director's Rehearsal Readiness %
 *   dashboard updates live across devices!
 */

export interface RehearsalCheckInRecord {
  drill_key: string;
  performer_code: string;
  is_present: boolean;
  mastered_set_ids: string[];
  updated_at: string;
}

export interface LiveRehearsalState {
  /** Map of `${performerCode}` -> true if checked in present */
  presentByCode: Record<string, boolean>;
  /** Map of `${performerCode}::${setId}` -> true if mastered */
  masteredByKey: Record<string, boolean>;
  /** Whether Supabase cloud sync is actively connected */
  cloudConnected: boolean;
  /** Timestamp of last successful sync */
  lastSyncAt: number;
}

const CHANNEL_NAME = 'martsa-rehearsal-sync-v1';
let cloudTableUnavailable = false;

function getSupabaseEnv(): { url: string; key: string } | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const url = env?.VITE_SUPABASE_URL?.trim();
  const key = (env?.VITE_SUPABASE_PUBLISHABLE_KEY || env?.VITE_SUPABASE_ANON_KEY)?.trim();
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ''), key };
}

export function buildDrillSyncKey(showName: string, activeDrillId?: string | null): string {
  const cleanName = (showName || 'untitled-drill')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (cleanName.length >= 2) return cleanName;
  return (activeDrillId || 'martsa-drill').slice(0, 64);
}

/** Reads local browser check-ins & mastered sets for a given showName */
export function readLocalRehearsalState(showName: string): {
  presentByCode: Record<string, boolean>;
  masteredByKey: Record<string, boolean>;
} {
  const presentByCode: Record<string, boolean> = {};
  const masteredByKey: Record<string, boolean> = {};
  try {
    const checkInMap: Record<string, boolean> = JSON.parse(
      localStorage.getItem('martsa-student-checked-in') || '{}'
    );
    const prefix = `${showName}::`;
    for (const [k, v] of Object.entries(checkInMap)) {
      if (v && k.startsWith(prefix)) {
        presentByCode[k.slice(prefix.length)] = true;
      }
    }
    const learnedMap: Record<string, boolean> = JSON.parse(
      localStorage.getItem('martsa-student-learned') || '{}'
    );
    for (const [k, v] of Object.entries(learnedMap)) {
      if (v && k.startsWith(prefix)) {
        masteredByKey[k.slice(prefix.length)] = true;
      }
    }
  } catch {
    // ignore storage errors
  }
  return { presentByCode, masteredByKey };
}

/** Broadcasts a live update to any open Director tab on the same device */
function broadcastLocalUpdate(drillKey: string) {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type: 'rehearsal-updated', drillKey, ts: Date.now() });
    ch.close();
  } catch {
    // ignore
  }
}

/**
 * Upserts a student's live attendance check-in + mastered Set IDs to Supabase
 * (and notifies local tabs immediately). Gracefully no-ops cloud call if offline.
 */
export async function syncStudentRehearsalCheckIn(params: {
  showName: string;
  activeDrillId?: string | null;
  performerCode: string;
  isPresent: boolean;
  masteredSetIds: string[];
}): Promise<boolean> {
  const drillKey = buildDrillSyncKey(params.showName, params.activeDrillId);
  broadcastLocalUpdate(drillKey);

  const env = getSupabaseEnv();
  if (!env || cloudTableUnavailable) return false;

  try {
    const res = await fetch(
      `${env.url}/rest/v1/rehearsal_checkins?on_conflict=drill_key,performer_code`,
      {
        method: 'POST',
        headers: {
          apikey: env.key,
          Authorization: `Bearer ${env.key}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          drill_key: drillKey,
          performer_code: params.performerCode,
          is_present: params.isPresent,
          mastered_set_ids: params.masteredSetIds,
          updated_at: new Date().toISOString(),
        }),
      }
    );
    if (res.status === 404) {
      cloudTableUnavailable = true;
      return false;
    }
    return res.ok;
  } catch {
    return false;
  }
}

/** Fetches all live student check-in rows for this drill from Supabase */
export async function fetchCloudRehearsalCheckIns(
  drillKey: string
): Promise<{ ok: boolean; rows: RehearsalCheckInRecord[] }> {
  const env = getSupabaseEnv();
  if (!env || cloudTableUnavailable) return { ok: false, rows: [] };

  try {
    const res = await fetch(
      `${env.url}/rest/v1/rehearsal_checkins?drill_key=eq.${encodeURIComponent(drillKey)}&select=drill_key,performer_code,is_present,mastered_set_ids,updated_at`,
      {
        headers: {
          apikey: env.key,
          Authorization: `Bearer ${env.key}`,
        },
      }
    );
    if (res.status === 404) {
      cloudTableUnavailable = true;
      return { ok: false, rows: [] };
    }
    if (!res.ok) return { ok: false, rows: [] };
    const rows = (await res.json()) as RehearsalCheckInRecord[];
    return { ok: true, rows: Array.isArray(rows) ? rows : [] };
  } catch {
    return { ok: false, rows: [] };
  }
}

/**
 * Subscribes the Director's Rehearsal Readiness dashboard to live student updates
 * across BOTH Supabase cloud (4s polling) AND instant same-device BroadcastChannel!
 */
export function subscribeLiveRehearsalReadiness(
  showName: string,
  activeDrillId: string | null | undefined,
  onUpdate: (state: LiveRehearsalState) => void
): () => void {
  const drillKey = buildDrillSyncKey(showName, activeDrillId);
  let stopped = false;

  const refresh = async () => {
    const local = readLocalRehearsalState(showName);
    const presentByCode: Record<string, boolean> = { ...local.presentByCode };
    const masteredByKey: Record<string, boolean> = { ...local.masteredByKey };

    const cloud = await fetchCloudRehearsalCheckIns(drillKey);
    if (stopped) return;

    if (cloud.ok) {
      for (const row of cloud.rows) {
        if (row.is_present) {
          presentByCode[row.performer_code] = true;
        }
        for (const setId of row.mastered_set_ids ?? []) {
          masteredByKey[`${row.performer_code}::${setId}`] = true;
        }
      }
    }

    onUpdate({
      presentByCode,
      masteredByKey,
      cloudConnected: cloud.ok,
      lastSyncAt: Date.now(),
    });
  };

  void refresh();
  const intervalId = window.setInterval(() => {
    void refresh();
  }, 4000);

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = (ev) => {
        if (ev.data?.drillKey === drillKey) {
          void refresh();
        }
      };
    } catch {
      ch = null;
    }
  }

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    if (ch) {
      try {
        ch.close();
      } catch {
        // ignore
      }
    }
  };
}
