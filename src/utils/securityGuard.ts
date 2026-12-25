/**
 * Martsa! Anti-Clone Domain Guard + AES-GCM Encrypted `.martsa` Backup Helpers
 * - Prevents unauthorized framing/clickjacking and mirror hosting when `VITE_ALLOWED_HOSTS` is set
 * - Provides zero-dependency Web Crypto (PBKDF2 + AES-GCM) password encryption for `.martsa.json` files
 */

const LOCAL_SAFE_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '']);

/**
 * Verifies the app is running on an authorized origin (always permits local dev,
 * Capacitor Android/iOS native WebView, and Tauri Desktop WebView).
 * Returns `{ allowed: true }` or `{ allowed: false, reason }`.
 */
export function checkOriginAuthorized(): { allowed: boolean; reason?: string } {
  if (typeof window === 'undefined') return { allowed: true };

  // 1. Block unauthorized cross-origin iframe embedding (anti-clickjacking / clone wrapper)
  try {
    if (window.self !== window.top) {
      return {
        allowed: false,
        reason: 'Embedding Martsa! inside external frames is disabled for security.',
      };
    }
  } catch {
    return {
      allowed: false,
      reason: 'Embedding Martsa! inside external frames is disabled for security.',
    };
  }

  const proto = window.location.protocol;
  const host = window.location.hostname.toLowerCase();

  // Always allow local dev & native mobile/desktop shells (Capacitor / Tauri)
  if (
    LOCAL_SAFE_HOSTS.has(host) ||
    proto === 'capacitor:' ||
    proto === 'ionic:' ||
    proto === 'tauri:' ||
    proto === 'file:'
  ) {
    return { allowed: true };
  }

  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const rawAllowed = env?.VITE_ALLOWED_HOSTS?.trim();
  if (!rawAllowed) return { allowed: true };

  const allowedList = rawAllowed
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  const ok = allowedList.some((rule) =>
    rule.startsWith('*.') ? host.endsWith(rule.slice(1)) || host === rule.slice(2) : host === rule
  );

  if (!ok) {
    return {
      allowed: false,
      reason: `Unauthorized host "${host}". This build of Martsa! is licensed only for official domains.`,
    };
  }
  return { allowed: true };
}

// === AES-256-GCM Password Encryption for Portable `.martsa.json` Backups ===

export interface EncryptedMartsaEnvelope {
  martsaEncrypted: 1;
  alg: 'AES-GCM-256';
  salt: string;
  iv: string;
  ct: string;
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64(str: string): Uint8Array {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 120_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptMartsaJson(
  plainJson: string,
  passphrase: string
): Promise<EncryptedMartsaEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    new TextEncoder().encode(plainJson)
  );
  return {
    martsaEncrypted: 1,
    alg: 'AES-GCM-256',
    salt: toBase64(salt),
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptMartsaJson(
  envelope: EncryptedMartsaEnvelope,
  passphrase: string
): Promise<string> {
  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const ct = fromBase64(envelope.ct);
  const key = await deriveAesKey(passphrase, salt);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ct as BufferSource
  );
  return new TextDecoder().decode(plainBuf);
}

export function isEncryptedMartsaEnvelope(obj: unknown): obj is EncryptedMartsaEnvelope {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    (obj as EncryptedMartsaEnvelope).martsaEncrypted === 1 &&
    typeof (obj as EncryptedMartsaEnvelope).ct === 'string'
  );
}
