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
    const res = await fetch(`${env.url}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        apikey: env.key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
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
