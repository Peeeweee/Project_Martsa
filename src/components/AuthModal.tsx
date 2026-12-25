import React, { useEffect, useState } from 'react';
import {
  Lock,
  Cloud,
  CloudOff,
  LogOut,
  CheckCircle2,
  X,
  RefreshCw,
  ShieldCheck,
  FolderLock,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { buildSharedShowPayload } from '../utils/shareDrill';
import {
  fetchMyPrivateDrills,
  getStoredCloudUser,
  isCloudVaultConfigured,
  signInWithEmail,
  signOutCloud,
  signUpWithEmail,
  syncPrivateDrillToCloud,
  type CloudDrillSummary,
  type CloudUser,
} from '../utils/cloudVault';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onUserChange?: (user: CloudUser | null) => void;
}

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
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [cloudDrills, setCloudDrills] = useState<CloudDrillSummary[]>([]);

  const configured = isCloudVaultConfigured();

  useEffect(() => {
    if (!open || !user) return;
    fetchMyPrivateDrills(user).then((res) => {
      if (!res.error) setCloudDrills(res.drills);
    });
  }, [open, user]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus(null);
    if (!email.trim() || password.length < 6) {
      setError('Please enter a valid email and a password of at least 6 characters.');
      return;
    }
    setLoading(true);
    if (mode === 'signin') {
      const res = await signInWithEmail(email, password);
      setLoading(false);
      if (res.error || !res.user) {
        setError(res.error || 'Could not sign in.');
        return;
      }
      setUser(res.user);
      onUserChange?.(res.user);
      setStatus('Signed in! Your private cloud vault is unlocked.');
    } else {
      const res = await signUpWithEmail(email, password);
      setLoading(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      if (res.needsConfirm) {
        setStatus('Account created! Check your email to confirm, then sign in.');
        setMode('signin');
        return;
      }
      if (res.user) {
        setUser(res.user);
        onUserChange?.(res.user);
        setStatus('Private Vault account created and unlocked!');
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
      setError(res.error || 'Could not sync drill.');
      return;
    }
    setStatus(`Synced "${showName}" privately to your locked Cloud Vault!`);
    const list = await fetchMyPrivateDrills(user);
    if (!list.error) setCloudDrills(list.drills);
  };

  const handleSignOut = () => {
    signOutCloud();
    setUser(null);
    setCloudDrills([]);
    onUserChange?.(null);
    setStatus('Signed out — continuing safely in Offline Guest Mode.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/25 backdrop-blur-sm select-none"
      onClick={onClose}
    >
      <div
        className="spring-pop glass-panel w-full max-w-md rounded-3xl border-2 p-6 shadow-2xl space-y-4"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#E5482B]/15 border border-[#E5482B]/30 flex items-center justify-center text-[#E5482B]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="font-mono-meta text-[10px] font-bold uppercase tracking-widest text-[#E5482B]">
                PRIVATE BAND VAULT · RLS PROTECTED
              </div>
              <h2 className="font-display text-lg font-extrabold leading-tight">
                {user ? 'Your Private Cloud Vault' : 'Sign In to Your Private Vault'}
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full border cursor-pointer hover:opacity-80"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Privacy Guarantee Pill */}
        <div
          className="px-3.5 py-2.5 rounded-2xl border text-[11px] leading-relaxed flex items-start gap-2"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
        >
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
          <span>
            Every drill you save is <strong style={{ color: 'var(--text-primary)' }}>100% private to your account</strong>{' '}
            (enforced by database Row-Level Security). Nobody else can see your formations unless you share a QR link.
          </span>
        </div>

        {!configured && (
          <div className="px-3.5 py-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 text-[11px] text-amber-600 dark:text-amber-300 flex items-start gap-2">
            <CloudOff className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Offline Guest Mode Active:</strong> Your drills are saved privately on this device. To enable cross-device Cloud Sync, add <code>VITE_SUPABASE_URL</code> &amp; <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to <code>.env.local</code> and run <code>supabase/migrations/001_private_drills.sql</code>.
            </span>
          </div>
        )}

        {error && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-600 dark:text-rose-300 text-xs font-bold">
            {error}
          </div>
        )}
        {status && (
          <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{status}</span>
          </div>
        )}

        {user ? (
          <div className="space-y-3">
            <div
              className="p-3 rounded-2xl border flex items-center justify-between gap-2"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <div className="min-w-0">
                <div className="font-mono-meta text-[9px] font-bold uppercase text-emerald-500">
                  SIGNED IN · PRIVATE
                </div>
                <div className="text-xs font-extrabold truncate">{user.email}</div>
              </div>
              <button
                onClick={handleSignOut}
                className="px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-80 shrink-0"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <LogOut className="w-3 h-3" />
                <span>Sign Out</span>
              </button>
            </div>

            <button
              onClick={handleSyncCurrentDrill}
              disabled={syncing}
              className="btn-tactile w-full py-2.5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
            >
              <Cloud className={`w-4 h-4 ${syncing ? 'animate-pulse' : ''}`} />
              <span>{syncing ? 'Encrypting & Syncing…' : `Sync "${showName}" Privately to Cloud`}</span>
            </button>

            {cloudDrills.length > 0 && (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pt-1">
                <div className="font-mono-meta text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <FolderLock className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Your Private Cloud Drills ({cloudDrills.length})</span>
                </div>
                {cloudDrills.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => {
                      if (d.band_name) setBandName(d.band_name);
                      loadSharedShowPayload(d.payload);
                      setActiveStep('stage');
                      onClose();
                    }}
                    className="w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer hover:border-sky-500 transition-colors"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">{d.show_name}</div>
                      <div className="text-[10px] truncate" style={{ color: 'var(--text-secondary)' }}>
                        {d.band_name || 'Private Drill'} · {d.is_shared ? 'Shared POV' : '🔒 Private'}
                      </div>
                    </div>
                    <RefreshCw className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div
              className="grid grid-cols-2 p-1 rounded-xl border text-xs font-bold"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <button
                type="button"
                onClick={() => setMode('signin')}
                className="py-1.5 rounded-lg cursor-pointer transition-colors"
                style={{
                  backgroundColor: mode === 'signin' ? 'var(--bg-panel)' : 'transparent',
                  color: mode === 'signin' ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className="py-1.5 rounded-lg cursor-pointer transition-colors"
                style={{
                  backgroundColor: mode === 'signup' ? 'var(--bg-panel)' : 'transparent',
                  color: mode === 'signup' ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                Create Account
              </button>
            </div>

            <div className="space-y-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="director@yourband.org"
                className="w-full px-3.5 py-2.5 rounded-xl border bg-transparent text-xs font-semibold outline-none"
                style={{ borderColor: 'var(--border-strong)' }}
              />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min. 6 characters)"
                className="w-full px-3.5 py-2.5 rounded-xl border bg-transparent text-xs font-semibold outline-none"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>

            <button
              type="submit"
              disabled={loading || !configured}
              className="btn-tactile w-full py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
            >
              {loading
                ? 'Please wait…'
                : mode === 'signin'
                ? 'Unlock Private Vault →'
                : 'Create Private Account →'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 rounded-xl text-[11px] font-bold cursor-pointer hover:opacity-80"
              style={{ color: 'var(--text-secondary)' }}
            >
              Continue Offline as Guest (stays private on this device)
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
