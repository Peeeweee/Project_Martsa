import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, LogOut, Moon, Play, RefreshCw, Sun } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { UI_THEMES } from '../data/themes';
import { JiggyMartsaDrumIcon } from './JiggyIcons';
import { drawTimeline3DRealView } from '../utils/firstPerson3D';
import type { LightingMood } from '../three/BandScene3D';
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
  touchMyProfile,
  type CloudDrillSummary,
  type CloudUser,
  type UserProfile,
} from '../utils/cloudVault';

interface LandingPageProps {
  onEnterRoster: () => void;
  onResumeStage: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onEnterRoster,
  onResumeStage,
}) => {
  const {
    showName,
    bandName,
    setBandName,
    savedDrills,
    performers,
    instruments,
    sets,
    venue,
    fieldTheme,
    uniformColors,
    uiTheme,
    toggleDarkLight,
    loadSharedShowPayload,
  } = useBandStore();

  const isDark = UI_THEMES[uiTheme]?.isDark ?? false;
  const [mood, setMood] = useState<LightingMood>('golden');
  const [isEntering, setIsEntering] = useState(false);

  // Live Supabase Private Band Auth state right inside the front-door glass card!
  const [user, setUser] = useState<CloudUser | null>(() => getStoredCloudUser());
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cloudDrills, setCloudDrills] = useState<CloudDrillSummary[]>([]);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const configured = isCloudVaultConfigured();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instMap = useMemo(() => new Map(instruments.map((i) => [i.id, i])), [instruments]);

  const orbitRef = useRef({
    yaw: -14,
    targetYaw: -14,
    dragging: false,
    startX: 0,
    startYaw: -14,
    autoPhase: 0,
  });

  // Auto-capture Supabase email confirmation redirect session
  useEffect(() => {
    captureSessionFromUrlHash().then((captured) => {
      if (captured) {
        setUser(captured);
        touchMyProfile(captured, bandName);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load signed-in director's profile & private cloud drills
  useEffect(() => {
    if (!user) return;
    fetchMyProfile(user).then((p) => {
      if (p) setProfile(p);
    });
    fetchMyPrivateDrills(user).then((res) => {
      if (!res.error) setCloudDrills(res.drills);
    });
    touchMyProfile(user, bandName);
  }, [user, bandName]);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const loop = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(320, Math.round(rect.width));
        const h = Math.max(240, Math.round(rect.height));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const elapsed = (now - start) / 1000;
          const orb = orbitRef.current;
          if (!orb.dragging) {
            orb.autoPhase += 0.004;
          }
          const desiredYaw = orb.targetYaw + Math.sin(orb.autoPhase) * 8;
          orb.yaw += (desiredYaw - orb.yaw) * 0.08;

          drawTimeline3DRealView(
            ctx,
            w,
            h,
            'front-press',
            performers,
            instMap,
            venue,
            fieldTheme,
            uniformColors,
            elapsed,
            120,
            true,
            mood,
            orb.yaw
          );
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [performers, instMap, venue, fieldTheme, uniformColors, mood]);

  const hasExistingProgress = savedDrills.length > 0 || sets.length > 1;

  const triggerCinematicEnter = (fn: () => void) => {
    setIsEntering(true);
    setTimeout(() => fn(), 260);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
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
            ? 'Email not confirmed yet — open the confirmation link in your inbox, then sign in.'
            : res.error || 'Invalid email or password.'
        );
        return;
      }
      setUser(res.user);
      touchMyProfile(res.user, bandName);
      logUsageEvent(res.user, 'sign_in', { bandName });
      triggerCinematicEnter(onEnterRoster);
    } else {
      const res = await signUpWithEmail(email, password);
      setLoading(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      if (res.needsConfirm) {
        setStatus('Confirmation link sent — check your inbox, then sign in.');
        setMode('signin');
        return;
      }
      if (res.user) {
        setUser(res.user);
        touchMyProfile(res.user, bandName);
        logUsageEvent(res.user, 'sign_up', { bandName });
        triggerCinematicEnter(onEnterRoster);
      }
    }
  };

  const handleSignOut = () => {
    signOutCloud();
    setUser(null);
    setProfile(null);
    setCloudDrills([]);
    setError(null);
    setStatus(null);
  };

  const planLabel =
    profile?.plan === 'corps'
      ? 'CORPS PLAN'
      : profile?.plan === 'pro'
      ? 'PRO PLAN'
      : 'FREE STARTER';

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden select-none transition-all duration-300 ${
        isEntering ? 'scale-[1.03] opacity-0' : 'scale-100 opacity-100'
      }`}
      style={{ color: 'var(--text-primary)' }}
    >
      {/* FULL-BLEED INTERACTIVE 3D STADIUM BACKGROUND */}
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          orbitRef.current.dragging = true;
          orbitRef.current.startX = e.clientX;
          orbitRef.current.startYaw = orbitRef.current.targetYaw;
        }}
        onPointerMove={(e) => {
          if (orbitRef.current.dragging) {
            const dx = e.clientX - orbitRef.current.startX;
            orbitRef.current.targetYaw = orbitRef.current.startYaw + dx * 0.28;
          } else {
            const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 14;
            orbitRef.current.targetYaw = -12 + nx;
          }
        }}
        onPointerUp={() => {
          orbitRef.current.dragging = false;
        }}
        onPointerLeave={() => {
          orbitRef.current.dragging = false;
        }}
        className="absolute inset-0 w-full h-full block cursor-grab active:cursor-grabbing"
      />

      {/* Soft Editorial Scrim */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(105deg, rgba(11,13,18,0.82) 0%, rgba(11,13,18,0.48) 42%, rgba(11,13,18,0.10) 74%, rgba(11,13,18,0.32) 100%)',
        }}
      />

      {/* TOP FLOATING CHROME */}
      <header className="relative z-20 h-16 px-6 sm:px-10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/95 text-[#111113] shadow-lg">
            <JiggyMartsaDrumIcon size={17} />
            <span className="font-display font-bold text-sm tracking-tight">Martsa!</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#E5482B]" />
          </div>
          <span className="hidden sm:inline font-mono-meta text-[10px] tracking-[0.22em] uppercase text-white/75">
            FIELD CHOREOGRAPHY STUDIO
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="glass-panel p-0.5 rounded-xl flex items-center gap-0.5 font-mono-meta text-[10px]">
            {(
              [
                { id: 'golden', label: 'Golden' },
                { id: 'midday', label: 'Midday' },
                { id: 'night', label: 'Night' },
              ] as Array<{ id: LightingMood; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => setMood(m.id)}
                className="px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-all"
                style={{
                  backgroundColor: mood === m.id ? '#E5482B' : 'transparent',
                  color: mood === m.id ? '#ffffff' : 'var(--text-primary)',
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            onClick={toggleDarkLight}
            title={isDark ? 'Switch to Light Paper' : 'Switch to Obsidian Dark'}
            className="glass-panel w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer hover:scale-105 transition-transform"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* MAIN FULL-BLEED EDITORIAL LOGIN CARD */}
      <main className="relative z-20 h-[calc(100vh-128px)] px-6 sm:px-10 flex items-center">
        <div className="w-full max-w-md space-y-5 spring-pop">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 font-mono-meta text-[10px] font-bold tracking-[0.18em] uppercase text-amber-300/95">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>3D MARCHING BAND &amp; DRUM &amp; LYRE STUDIO</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl font-bold leading-[1.02] tracking-tight text-white">
              Own every count.{' '}
              <span className="text-[#FF6B4A]">Move as one.</span>
            </h1>
          </div>

          {/* Clean Frosted Login / Director Welcome Card */}
          <div
            className="glass-panel rounded-2xl p-5 space-y-4 shadow-2xl"
            style={{ color: 'var(--text-primary)' }}
          >
            {user ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-mono-meta text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span>{planLabel}</span>
                    </div>
                    <div className="text-sm font-extrabold truncate mt-0.5">{user.email}</div>
                  </div>
                  <button
                    onClick={handleSignOut}
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-80 shrink-0"
                    style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Sign out</span>
                  </button>
                </div>

                <div className="space-y-2">
                  <button
                    onClick={() => triggerCinematicEnter(onEnterRoster)}
                    className="btn-tactile w-full py-3 px-4 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                    style={{ backgroundColor: '#E5482B', color: '#ffffff' }}
                  >
                    <span>Start New Drill</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  {hasExistingProgress && (
                    <button
                      onClick={() => triggerCinematicEnter(onResumeStage)}
                      className="w-full py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Play className="w-3 h-3 text-emerald-500" />
                      <span className="truncate">Resume &ldquo;{showName}&rdquo; on Stage</span>
                    </button>
                  )}
                </div>

                {cloudDrills.length > 0 && (
                  <div className="pt-2.5 border-t space-y-1.5" style={{ borderColor: 'var(--border-color)' }}>
                    <div className="font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                      Private Cloud Drills ({cloudDrills.length})
                    </div>
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {cloudDrills.map((d) => (
                        <button
                          key={d.id}
                          onClick={() => {
                            if (d.band_name) setBandName(d.band_name);
                            loadSharedShowPayload(d.payload);
                            triggerCinematicEnter(onResumeStage);
                          }}
                          className="w-full px-3 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer hover:border-[#E5482B] transition-colors"
                          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                        >
                          <span className="text-xs font-bold truncate">{d.show_name}</span>
                          <RefreshCw className="w-3 h-3 opacity-60 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg font-bold tracking-tight">
                    {mode === 'signin' ? 'Sign in' : 'Create account'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                      setError(null);
                      setStatus(null);
                    }}
                    className="text-xs font-semibold cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {mode === 'signin' ? (
                      <>
                        New band? <span className="font-bold text-[#E5482B] underline underline-offset-2">Sign up</span>
                      </>
                    ) : (
                      <>
                        Have an account? <span className="font-bold text-[#E5482B] underline underline-offset-2">Sign in</span>
                      </>
                    )}
                  </button>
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
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="director@yourband.org"
                    className="w-full px-3.5 py-2.5 rounded-xl border text-xs font-semibold outline-none transition-colors focus:border-[#E5482B]"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                    }}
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
                      className="w-full pl-3.5 pr-9 py-2.5 rounded-xl border text-xs font-semibold outline-none transition-colors focus:border-[#E5482B]"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                      }}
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

                <button
                  type="submit"
                  disabled={loading || !configured}
                  className="btn-tactile w-full py-3 px-4 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: '#E5482B', color: '#ffffff' }}
                >
                  <span>
                    {loading
                      ? 'Authenticating…'
                      : mode === 'signin'
                      ? 'Sign In'
                      : 'Create Account'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div
                  className="pt-2.5 border-t flex items-center justify-between font-mono-meta text-[10px]"
                  style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                >
                  <button
                    type="button"
                    onClick={() => triggerCinematicEnter(onEnterRoster)}
                    className="font-bold hover:underline cursor-pointer"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Continue offline →
                  </button>
                  {hasExistingProgress ? (
                    <button
                      type="button"
                      onClick={() => triggerCinematicEnter(onResumeStage)}
                      className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Resume Stage
                    </button>
                  ) : (
                    <span>100% Offline Ready</span>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      {/* Clean bottom spacer */}
      <div className="h-8" />
    </div>
  );
};
