import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  Eye,
  EyeOff,
  LogOut,
  RefreshCw,
  X,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { buildSharedShowPayload } from '../utils/shareDrill';
import { JiggyMartsaDrumIcon } from './JiggyIcons';
import {
  captureSessionFromUrlHash,
  fetchMyPrivateDrills,
  fetchMyProfile,
  getStoredCloudUser,
  isCloudVaultConfigured,
  logUsageEvent,
  signInWithEmail,
  signOutCloud,
  signUpWithEmail,
  syncPrivateDrillToCloud,
  touchMyProfile,
  type CloudDrillSummary,
  type CloudUser,
  type UserProfile,
} from '../utils/cloudVault';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onUserChange?: (user: CloudUser | null) => void;
}

/**
 * Editorial Split-Panel Private Studio Auth (Anti-AI-Slop):
 * Asymmetric 2-column Swiss-grid card — obsidian yard-grid left column, crisp high-contrast form on right.
 */
export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onUserChange }) => {
  const {
    activeDrillId,
    bandName,
    showName,
    activeDrillPurpose,
    venue,
    fieldTheme,
    uniformColors,
    instruments,
    performers,
    props,
    sets,
    loadSharedShowPayload,
    setBandName,
    setActiveStep,
  } = useBandStore();

  const [user, setUser] = useState<CloudUser | null>(() => getStoredCloudUser());
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [cloudDrills, setCloudDrills] = useState<CloudDrillSummary[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const configured = isCloudVaultConfigured();

  // Auto-complete sign-in if returning from a Supabase confirmation email link
  useEffect(() => {
    captureSessionFromUrlHash().then((captured) => {
      if (captured) {
        setUser(captured);
        onUserChange?.(captured);
        touchMyProfile(captured, bandName);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open || !user) return;
    fetchMyPrivateDrills(user).then((res) => {
      if (!res.error) setCloudDrills(res.drills);
    });
    fetchMyProfile(user).then((p) => {
      if (p) setProfile(p);
    });
    touchMyProfile(user, bandName);
  }, [open, user, bandName]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus(null);
    if (!email.trim() || password.length < 6) {
      setError('Enter a valid email and at least 6 characters for your password.');
      return;
    }
    setLoading(true);
    if (mode === 'signin') {
      const res = await signInWithEmail(email, password);
      setLoading(false);
      if (res.error || !res.user) {
        setError(
          res.error?.toLowerCase().includes('not confirmed')
            ? 'Email not confirmed yet — open the confirmation email from Supabase, then sign in.'
            : res.error || 'Could not sign in.'
        );
        return;
      }
      setUser(res.user);
      onUserChange?.(res.user);
      touchMyProfile(res.user, bandName);
      logUsageEvent(res.user, 'sign_in', { bandName });
      setStatus('Vault unlocked.');
    } else {
      const res = await signUpWithEmail(email, password);
      setLoading(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      if (res.needsConfirm) {
        setStatus('Confirmation link sent — check your email inbox, then sign in.');
        setMode('signin');
        return;
      }
      if (res.user) {
        setUser(res.user);
        onUserChange?.(res.user);
        touchMyProfile(res.user, bandName);
        logUsageEvent(res.user, 'sign_up', { bandName });
        setStatus('Account created & vault unlocked.');
      }
    }
  };

  const handleSyncCurrentDrill = async () => {
    if (!user) return;
    setSyncing(true);
    setError(null);
    setStatus(null);
    const payload = buildSharedShowPayload({
      showName,
      venue,
      fieldTheme,
      uniformColors,
      instruments,
      performers,
      props,
      sets,
    });
    const res = await syncPrivateDrillToCloud({
      user,
      localDrillId: activeDrillId,
      bandName,
      showName,
      purpose: activeDrillPurpose || 'competition',
      payload,
      isShared: false,
    });
    setSyncing(false);
    if (!res.ok) {
      setError(res.error || 'Sync failed.');
      return;
    }
    setStatus(`Synced "${showName}" to your private vault.`);
    logUsageEvent(user, 'sync_drill', {
      showName,
      bandName,
      performers: performers.length,
      sets: sets.length,
    });
    const list = await fetchMyPrivateDrills(user);
    if (!list.error) setCloudDrills(list.drills);
  };

  const handleSignOut = () => {
    signOutCloud();
    setUser(null);
    setProfile(null);
    setCloudDrills([]);
    onUserChange?.(null);
    setStatus('Signed out — continuing offline.');
  };

  const planLabel =
    profile?.plan === 'corps'
      ? 'CORPS'
      : profile?.plan === 'pro'
      ? 'PRO'
      : 'FREE';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[4px] select-none"
      onClick={onClose}
    >
      <div
        className="spring-pop w-full max-w-[680px] rounded-2xl border overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-12"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* LEFT COLUMN: Obsidian Brand Plate with Architectural Yard-Line Grid */}
        <div
          className="md:col-span-5 relative p-6 flex flex-col justify-between gap-8 overflow-hidden text-white"
          style={{
            backgroundColor: '#111317',
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        >
          {/* Subtle top Vermilion hairline */}
          <div className="absolute top-0 inset-x-0 h-[2px] bg-[#E5482B]" />

          <div className="space-y-6 relative z-10">
            <div className="flex items-center gap-2">
              <JiggyMartsaDrumIcon size={18} />
              <span className="font-display font-bold text-sm tracking-tight">Martsa!</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#E5482B]" />
            </div>

            <div className="space-y-2">
              <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#E5482B]">
                PRIVATE STUDIO VAULT
              </div>
              <h2 className="font-display text-2xl font-bold leading-[1.12] tracking-tight text-white">
                Your drills.
                <br />
                Locked to your band.
              </h2>
            </div>

            <ul className="space-y-2.5 pt-2 border-t border-white/10 font-mono-meta text-[11px] text-zinc-300">
              <li className="flex items-center gap-2.5">
                <span className="text-[#E5482B] font-bold">01</span>
                <span>Row-level private storage</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="text-[#E5482B] font-bold">02</span>
                <span>Sync across laptop &amp; field</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="text-[#E5482B] font-bold">03</span>
                <span>Revocable student QR links</span>
              </li>
            </ul>
          </div>

          <div className="relative z-10 font-mono-meta text-[9px] uppercase tracking-[0.18em] text-zinc-500">
            OFFLINE-FIRST · AES-256 READY
          </div>
        </div>

        {/* RIGHT COLUMN: Clean Editorial Form / Vault Controls */}
        <div className="md:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5 relative">
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 p-1.5 rounded-lg cursor-pointer opacity-55 hover:opacity-100 transition-opacity"
            style={{ color: 'var(--text-primary)' }}
          >
            <X className="w-4 h-4" />
          </button>

          {user ? (
            <div className="space-y-5">
              <div className="pr-8 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="font-mono-meta text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                    CONNECTED · {planLabel} PLAN
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold truncate">{user.email}</h3>
              </div>

              {error && (
                <div className="text-xs font-semibold text-rose-600 dark:text-rose-400 border-l-2 border-rose-500 pl-3 py-0.5">
                  {error}
                </div>
              )}
              {status && (
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 border-l-2 border-emerald-500 pl-3 py-0.5">
                  {status}
                </div>
              )}

              <button
                onClick={handleSyncCurrentDrill}
                disabled={syncing}
                className="btn-tactile w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-between cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
              >
                <span className="flex items-center gap-2 truncate">
                  <Cloud className={`w-4 h-4 shrink-0 ${syncing ? 'animate-pulse' : ''}`} />
                  <span className="truncate">
                    {syncing ? 'Syncing…' : `Sync "${showName || 'Current Drill'}"`}
                  </span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>

              <div className="space-y-2">
                <div
                  className="font-mono-meta text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Saved in Your Vault ({cloudDrills.length})
                </div>
                {cloudDrills.length === 0 ? (
                  <div
                    className="py-4 px-3 rounded-xl border border-dashed text-xs text-center"
                    style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                  >
                    No cloud drills yet — click Sync above to lock your first drill.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                    {cloudDrills.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => {
                          if (d.band_name) setBandName(d.band_name);
                          loadSharedShowPayload(d.payload);
                          setActiveStep('stage');
                          onClose();
                        }}
                        className="w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors hover:border-[#E5482B]"
                        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{d.show_name}</div>
                          <div className="font-mono-meta text-[10px] truncate" style={{ color: 'var(--text-secondary)' }}>
                            {d.band_name || 'Private'} · {d.is_shared ? 'SHARED' : 'PRIVATE'}
                          </div>
                        </div>
                        <RefreshCw className="w-3.5 h-3.5 opacity-60 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-color)' }}>
                <button
                  onClick={handleSignOut}
                  className="text-xs font-semibold flex items-center gap-1.5 cursor-pointer opacity-70 hover:opacity-100"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
                <button
                  onClick={onClose}
                  className="text-xs font-semibold cursor-pointer opacity-70 hover:opacity-100"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="pr-8">
                <h3 className="font-display text-xl font-bold tracking-tight">
                  {mode === 'signin' ? 'Sign in' : 'Create account'}
                </h3>
                <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                  {mode === 'signin' ? (
                    <>
                      New to Martsa!?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode('signup');
                          setError(null);
                          setStatus(null);
                        }}
                        className="font-bold underline underline-offset-2 cursor-pointer text-[#E5482B]"
                      >
                        Create an account
                      </button>
                    </>
                  ) : (
                    <>
                      Already have a vault?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode('signin');
                          setError(null);
                          setStatus(null);
                        }}
                        className="font-bold underline underline-offset-2 cursor-pointer text-[#E5482B]"
                      >
                        Sign in
                      </button>
                    </>
                  )}
                </p>
              </div>

              {error && (
                <div className="text-xs font-semibold text-rose-600 dark:text-rose-400 border-l-2 border-rose-500 pl-3 py-0.5 leading-relaxed">
                  {error}
                </div>
              )}
              {status && (
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 border-l-2 border-emerald-500 pl-3 py-0.5 leading-relaxed">
                  {status}
                </div>
              )}

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span
                    className="font-mono-meta text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Email
                  </span>
                  <input
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="director@yourband.org"
                    className="w-full px-3.5 py-2.5 rounded-xl border bg-transparent text-xs font-semibold outline-none transition-colors focus:border-[#E5482B]"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                </label>

                <label className="block space-y-1">
                  <span
                    className="font-mono-meta text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Password
                  </span>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border bg-transparent text-xs font-semibold outline-none transition-colors focus:border-[#E5482B]"
                      style={{ borderColor: 'var(--border-color)' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 opacity-55 hover:opacity-100 cursor-pointer"
                    >
                      {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading || !configured}
                className="btn-tactile w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-between cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
              >
                <span>
                  {loading
                    ? 'Authenticating…'
                    : mode === 'signin'
                    ? 'Enter Private Vault'
                    : 'Create Private Account'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="pt-2 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                <span>{configured ? 'Encrypted via Supabase' : 'Offline mode'}</span>
                <button
                  type="button"
                  onClick={onClose}
                  className="font-semibold hover:underline cursor-pointer"
                >
                  Continue offline
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
