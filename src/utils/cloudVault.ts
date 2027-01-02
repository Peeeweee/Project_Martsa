/**
 * Martsa! Private Cloud Vault (Supabase Auth + Row-Level Security REST Client)
 * Zero extra npm dependencies — uses native `fetch` against Supabase Auth & PostgREST.
 * Gracefully falls back to 100% Offline Guest Mode when Supabase env vars are not configured.
 */

import type { SharedShowPayload } from './shareDrill';

export interface CloudUser {
  id: string;
  email: string;
  accessToken: string;
  refreshToken: string;
}

export type MartsaPlan = 'free' | 'pro' | 'corps';

export const MARTSA_PLAN_META: Record<
  MartsaPlan,
  { label: string; maxCloudDrills: number; maxMarchers: number; badgeColor: string; summary: string }
> = {
  free: {
    label: 'FREE BETA',
    maxCloudDrills: 5,
    maxMarchers: 64,
    badgeColor: '#0284c7',
    summary: '5 Private Cloud Drills · Offline Local Unlimited · 3D POV & QR',
  },
  pro: {
    label: 'PRO DIRECTOR',
    maxCloudDrills: 100,
    maxMarchers: 300,
    badgeColor: '#10b981',
    summary: 'Unlimited Cloud Vault · 300 Marchers · 9:16 Reels & Full PDF Binder',
  },
  corps: {
    label: 'CORPS / SCHOOL',
    maxCloudDrills: 500,
    maxMarchers: 300,
    badgeColor: '#f59e0b',
    summary: 'Multi-Trainer Team Sync · Priority Support · Full School License',
  },
};

export interface UserProfile {
  id: string;
  email: string | null;
  band_name: string;
  plan: MartsaPlan;
  last_seen_at: string;
}

export interface CloudDrillSummary {
  id: string;
  local_drill_id: string;
  band_name: string;
  show_name: string;
  purpose: string;
  is_shared: boolean;
  share_code: string | null;
  updated_at: string;
  payload: SharedShowPayload;
}

const SESSION_KEY = 'martsa-cloud-session-v1';

function getEnv(): { url: string; key: string } | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const url = env?.VITE_SUPABASE_URL?.trim();
  const key = (env?.VITE_SUPABASE_PUBLISHABLE_KEY || env?.VITE_SUPABASE_ANON_KEY)?.trim();
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ''), key };
}

export function isCloudVaultConfigured(): boolean {
  return getEnv() !== null;
}

export function getStoredCloudUser(): CloudUser | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CloudUser;
    return parsed?.id && parsed?.accessToken ? parsed : null;
  } catch {
    return null;
  }
}

function saveCloudUser(user: CloudUser | null) {
  if (!user) {
    localStorage.removeItem(SESSION_KEY);
  } else {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  }
}

export function signOutCloud(): void {
  saveCloudUser(null);
}

/**
 * Automatically captures a Supabase Auth session when the user clicks
 * an email confirmation link (`#access_token=...&refresh_token=...`).
 */
export async function captureSessionFromUrlHash(): Promise<CloudUser | null> {
  if (typeof window === 'undefined' || !window.location.hash.includes('access_token=')) {
    return null;
  }
  const env = getEnv();
  if (!env) return null;
  try {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token') || '';
    if (!accessToken) return null;

    const res = await fetch(`${env.url}/auth/v1/user`, {
      headers: {
        apikey: env.key,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) return null;
    const u = await res.json();
    if (!u?.id) return null;

    const user: CloudUser = {
      id: u.id,
      email: u.email || '',
      accessToken,
      refreshToken,
    };
    saveCloudUser(user);
    // Clean sensitive token fragment out of the browser address bar
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return user;
  } catch {
    return null;
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user: CloudUser | null; error?: string }> {
  const env = getEnv();
  if (!env) {
    return { user: null, error: 'Cloud Vault is not configured yet (add VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY in .env.local).' };
  }
  try {
    const res = await fetch(`${env.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: env.key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = await res.json();
    if (!res.ok || !data?.access_token || !data?.user?.id) {
      return { user: null, error: data?.error_description || data?.msg || 'Invalid email or password.' };
    }
    const user: CloudUser = {
      id: data.user.id,
      email: data.user.email || email.trim(),
      accessToken: data.access_token,
      refreshToken: data.refresh_token || '',
    };
    saveCloudUser(user);
    return { user };
  } catch {
    return { user: null, error: 'Could not reach Supabase Auth. Check your internet connection.' };
  }
}

export async function signUpWithEmail(
  email: string,
  password: string
): Promise<{ user: CloudUser | null; needsConfirm?: boolean; error?: string }> {
  const env = getEnv();
  if (!env) {
    return { user: null, error: 'Cloud Vault is not configured yet (add VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY in .env.local).' };
  }
  try {
    const redirectTo =
      typeof window !== 'undefined' ? window.location.origin : undefined;
    const res = await fetch(`${env.url}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        apikey: env.key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: email.trim(),
        password,
        ...(redirectTo ? { options: { emailRedirectTo: redirectTo } } : {}),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { user: null, error: data?.msg || data?.error_description || 'Sign up failed.' };
    }
    if (data?.access_token && data?.user?.id) {
      const user: CloudUser = {
        id: data.user.id,
        email: data.user.email || email.trim(),
        accessToken: data.access_token,
        refreshToken: data.refresh_token || '',
      };
      saveCloudUser(user);
      return { user };
    }
    return { user: null, needsConfirm: true };
  } catch {
    return { user: null, error: 'Could not reach Supabase Auth. Check your internet connection.' };
  }
}

/** Syncs the active drill privately into `public.user_drills` (RLS enforces owner_id = auth.uid()) */
export async function syncPrivateDrillToCloud(params: {
  user: CloudUser;
  localDrillId: string;
  bandName: string;
  showName: string;
  purpose: string;
  payload: SharedShowPayload;
  isShared?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const env = getEnv();
  if (!env) return { ok: false, error: 'Supabase not configured' };

  try {
    const res = await fetch(
      `${env.url}/rest/v1/user_drills?on_conflict=owner_id,local_drill_id`,
      {
        method: 'POST',
        headers: {
          apikey: env.key,
          Authorization: `Bearer ${params.user.accessToken}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          owner_id: params.user.id,
          local_drill_id: params.localDrillId,
          band_name: params.bandName,
          show_name: params.showName,
          purpose: params.purpose,
          payload: params.payload,
          is_shared: params.isShared ?? false,
          updated_at: new Date().toISOString(),
        }),
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, error: txt || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network error while syncing private drill.' };
  }
}

/** Fetches ONLY the signed-in user's own private drills (enforced by Postgres RLS) */
export async function fetchMyPrivateDrills(
  user: CloudUser
): Promise<{ drills: CloudDrillSummary[]; error?: string }> {
  const env = getEnv();
  if (!env) return { drills: [], error: 'Supabase not configured' };

  try {
    const res = await fetch(
      `${env.url}/rest/v1/user_drills?select=id,local_drill_id,band_name,show_name,purpose,is_shared,share_code,updated_at,payload&order=updated_at.desc`,
      {
        headers: {
          apikey: env.key,
          Authorization: `Bearer ${user.accessToken}`,
        },
      }
    );
    if (!res.ok) return { drills: [], error: `HTTP ${res.status}` };
    const data = (await res.json()) as CloudDrillSummary[];
    return { drills: Array.isArray(data) ? data : [] };
  } catch {
    return { drills: [], error: 'Could not load private cloud drills.' };
  }
}

/** Reads the signed-in user's server-verified profile & plan tier (`free` | `pro` | `corps`) */
export async function fetchMyProfile(user: CloudUser): Promise<UserProfile | null> {
  const env = getEnv();
  if (!env) return null;
  try {
    const res = await fetch(
      `${env.url}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,band_name,plan,last_seen_at`,
      {
        headers: {
          apikey: env.key,
          Authorization: `Bearer ${user.accessToken}`,
        },
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as UserProfile[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

/** Updates band_name & last_seen_at (RLS + DB trigger guarantees client can never tamper with `plan`) */
export async function touchMyProfile(user: CloudUser, bandName?: string): Promise<void> {
  const env = getEnv();
  if (!env) return;
  try {
    const patch: Record<string, string> = { last_seen_at: new Date().toISOString() };
    if (bandName && bandName.trim()) patch.band_name = bandName.trim();
    await fetch(`${env.url}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}`, {
      method: 'PATCH',
      headers: {
        apikey: env.key,
        Authorization: `Bearer ${user.accessToken}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(patch),
    });
  } catch {
    // non-blocking telemetry
  }
}

/** Deletes one private cloud drill owned by the signed-in user (enforced by Postgres RLS) */
export async function deletePrivateCloudDrill(
  user: CloudUser,
  cloudRowId: string
): Promise<{ ok: boolean; error?: string }> {
  const env = getEnv();
  if (!env) return { ok: false, error: 'Supabase not configured' };
  try {
    const res = await fetch(
      `${env.url}/rest/v1/user_drills?id=eq.${encodeURIComponent(cloudRowId)}`,
      {
        method: 'DELETE',
        headers: {
          apikey: env.key,
          Authorization: `Bearer ${user.accessToken}`,
          Prefer: 'return=minimal',
        },
      }
    );
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not delete cloud drill.' };
  }
}

/** Logs a lightweight usage event (e.g., sign_in, sync_drill) to monitor active bands & features */
export async function logUsageEvent(
  user: CloudUser,
  eventName: string,
  meta: Record<string, unknown> = {}
): Promise<void> {
  const env = getEnv();
  if (!env) return;
  try {
    await fetch(`${env.url}/rest/v1/usage_events`, {
      method: 'POST',
      headers: {
        apikey: env.key,
        Authorization: `Bearer ${user.accessToken}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        user_id: user.id,
        event_name: eventName,
        meta,
      }),
    });
  } catch {
    // non-blocking telemetry
  }
}
