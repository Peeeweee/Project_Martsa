import { describe, expect, it } from 'vitest';
import {
  decryptMartsaJson,
  encryptMartsaJson,
  isEncryptedMartsaEnvelope,
} from '../securityGuard';

describe('Martsa! AES-256-GCM Backup Encryption', () => {
  it('encrypts and decrypts a show payload with the correct password and rejects a wrong password', async () => {
    const sample = JSON.stringify({ v: 1, showName: 'Musikahan Secret Routine', sets: [1, 2, 3] });
    const env = await encryptMartsaJson(sample, 'blue-eagles-2026');

    expect(isEncryptedMartsaEnvelope(env)).toBe(true);
    expect(env.ct).not.toContain('Musikahan');

    const restored = await decryptMartsaJson(env, 'blue-eagles-2026');
    expect(restored).toBe(sample);

    await expect(decryptMartsaJson(env, 'wrong-pass')).rejects.toThrow();
  });
});
