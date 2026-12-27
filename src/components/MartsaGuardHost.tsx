import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert, ShieldCheck, Archive, Pencil, X, RotateCcw, KeyRound } from 'lucide-react';
import {
  dismissGuardNotice,
  getMartsaGuardState,
  resolveGuardConfirm,
  resolveGuardPrompt,
  subscribeMartsaGuard,
  type GuardNotice,
  type GuardTone,
} from '../utils/martsaGuard';

const TONE_ACCENT: Record<GuardTone, { stripe: string; badgeText: string; btnBg: string; btnText: string }> = {
  danger: {
    stripe: '#E5482B',
    badgeText: '#E5482B',
    btnBg: '#E5482B',
    btnText: '#ffffff',
  },
  warning: {
    stripe: '#d97706',
    badgeText: '#d97706',
    btnBg: '#d97706',
    btnText: '#ffffff',
  },
  success: {
    stripe: '#10b981',
    badgeText: '#10b981',
    btnBg: '#10b981',
    btnText: '#ffffff',
  },
  info: {
    stripe: '#0284c7',
    badgeText: '#0284c7',
    btnBg: '#0284c7',
    btnText: '#ffffff',
  },
};

const ToneIcon: React.FC<{ tone: GuardTone; isPrompt?: boolean }> = ({ tone, isPrompt }) => {
  if (isPrompt) return <KeyRound className="w-4 h-4 shrink-0" style={{ color: TONE_ACCENT[tone].stripe }} />;
  if (tone === 'danger') return <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: TONE_ACCENT[tone].stripe }} />;
  if (tone === 'warning') return <Archive className="w-4 h-4 shrink-0" style={{ color: TONE_ACCENT[tone].stripe }} />;
  if (tone === 'success') return <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: TONE_ACCENT[tone].stripe }} />;
  return <Pencil className="w-4 h-4 shrink-0" style={{ color: TONE_ACCENT[tone].stripe }} />;
};

/** Individual auto-dismissing toast card that pauses its timer cleanly on hover (Sonner pattern). */
const NoticeCard: React.FC<{
  notice: GuardNotice;
  index: number;
  expanded: boolean;
}> = ({ notice, index, expanded }) => {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (hovered) return;
    const t = window.setTimeout(() => dismissGuardNotice(notice.id), notice.durationMs);
    return () => window.clearTimeout(t);
  }, [hovered, notice.id, notice.durationMs]);

  const accent = TONE_ACCENT[notice.tone];
  const offsetY = expanded ? index * 68 : index * 9;
  const scale = expanded ? 1 : Math.max(0.88, 1 - index * 0.045);
  const opacity = index > 2 && !expanded ? 0 : 1 - index * 0.12;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="pointer-events-auto absolute top-0 right-0 w-80 max-w-[calc(100vw-2rem)] rounded-xl border shadow-lg overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text-primary)',
        transform: `translateY(${offsetY}px) scale(${scale})`,
        transformOrigin: 'top right',
        opacity,
        zIndex: 40 - index,
        transition: 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease',
      }}
    >
      <div className="flex items-stretch">
        {/* Crisp 3px left architectural signal stripe */}
        <div className="w-[3px] shrink-0" style={{ backgroundColor: accent.stripe }} />

        <div className="flex-1 min-w-0 px-3 py-2.5 flex items-start gap-2.5">
          <div className="mt-0.5">
            <ToneIcon tone={notice.tone} />
          </div>

          <div className="flex-1 min-w-0">
            <div
              className="font-mono-meta text-[9px] font-extrabold uppercase tracking-wider leading-none"
              style={{ color: accent.badgeText }}
            >
              {notice.tag}
            </div>
            <div className="text-xs font-bold leading-snug mt-0.5 truncate">{notice.title}</div>
            {notice.description && (
              <div
                className="text-[11px] leading-snug mt-0.5 line-clamp-2"
                style={{ color: 'var(--text-secondary)' }}
              >
                {notice.description}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {notice.actionLabel && notice.onAction && (
              <button
                type="button"
                onClick={() => {
                  notice.onAction?.();
                  dismissGuardNotice(notice.id);
                }}
                className="px-2 py-1 rounded-md border text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>{notice.actionLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissGuardNotice(notice.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-md opacity-55 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Global Martsa! Security Guard & Tactile Action Notifier Host.
 * - Anti-AI-slop: crisp 1px structural borders, 3px left signal stripe, monospace receipt header,
 *   zero neon gradients, zero card-in-card soup, smooth cubic-bezier motion, Esc/Enter keyboard support.
 */
export const MartsaGuardHost: React.FC = () => {
  const [snap, setSnap] = useState(() => ({
    dialog: getMartsaGuardState().dialog,
    notices: [...getMartsaGuardState().notices],
  }));
  const [stackHovered, setStackHovered] = useState(false);
  const [promptValue, setPromptValue] = useState('');
  const [lastDialogRef, setLastDialogRef] = useState(snap.dialog);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => {
      const s = getMartsaGuardState();
      setSnap({ dialog: s.dialog, notices: [...s.notices] });
    };
    sync();
    return subscribeMartsaGuard(sync);
  }, []);

  if (snap.dialog !== lastDialogRef) {
    setLastDialogRef(snap.dialog);
    if (snap.dialog?.kind === 'prompt') {
      setPromptValue(snap.dialog.defaultValue ?? '');
    }
  }

  useEffect(() => {
    if (!snap.dialog) return;
    if (snap.dialog.kind === 'prompt') {
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (snap.dialog?.kind === 'confirm') resolveGuardConfirm(false);
        else resolveGuardPrompt(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snap.dialog]);

  const dialog = snap.dialog;
  const dialogTone: GuardTone = dialog?.tone ?? 'danger';
  const dialogAccent = TONE_ACCENT[dialogTone];

  return (
    <>
      {/* 1. Sonner-Style Stacked Action Notifiers (Top-Right, Never Overlaps Bottom Stage/Audio Bars!) */}
      {snap.notices.length > 0 && (
        <div
          onMouseEnter={() => setStackHovered(true)}
          onMouseLeave={() => setStackHovered(false)}
          className="pointer-events-none fixed top-16 right-4 z-[70] w-80 h-64"
        >
          {snap.notices.map((notice, idx) => (
            <NoticeCard
              key={notice.id}
              notice={notice}
              index={idx}
              expanded={stackHovered}
            />
          ))}
        </div>
      )}

      {/* 2. Security Layer Confirmation / Input Guard Sheet */}
      {dialog && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          onClick={() =>
            dialog.kind === 'confirm' ? resolveGuardConfirm(false) : resolveGuardPrompt(null)
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border shadow-2xl overflow-hidden flex items-stretch"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
              animation: 'martsaGuardPop 150ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Signature 3px Left Architectural Signal Bar */}
            <div className="w-1 shrink-0" style={{ backgroundColor: dialogAccent.stripe }} />

            <div className="flex-1 p-5 space-y-4 min-w-0">
              {/* Monospace Action Receipt Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <ToneIcon tone={dialogTone} isPrompt={dialog.kind === 'prompt'} />
                    <span
                      className="font-mono-meta text-[10px] font-extrabold uppercase tracking-widest"
                      style={{ color: dialogAccent.badgeText }}
                    >
                      SECURITY GUARD · {dialog.tag}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold tracking-tight leading-snug">
                    {dialog.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    dialog.kind === 'confirm' ? resolveGuardConfirm(false) : resolveGuardPrompt(null)
                  }
                  className="p-1 rounded-md opacity-55 hover:opacity-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Plain-English Description */}
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {dialog.description}
              </p>

              {/* Confirm Impact Strip */}
              {dialog.kind === 'confirm' && dialog.impact && (
                <div
                  className="px-3 py-2 rounded-lg border font-mono-meta text-[10px] leading-relaxed"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {dialog.impact}
                </div>
              )}

              {/* Prompt Input Field */}
              {dialog.kind === 'prompt' && (
                <form
                  id="martsa-guard-prompt-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!dialog.allowEmpty && !promptValue.trim()) return;
                    resolveGuardPrompt(promptValue);
                  }}
                >
                  <input
                    ref={inputRef}
                    type={dialog.inputType ?? 'text'}
                    value={promptValue}
                    onChange={(e) => setPromptValue(e.target.value)}
                    placeholder={dialog.placeholder}
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none bg-transparent"
                    style={{ borderColor: 'var(--border-strong)' }}
                  />
                </form>
              )}

              {/* Crisp Action Footer */}
              <div
                className="pt-2 border-t flex items-center justify-end gap-2"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <button
                  type="button"
                  onClick={() =>
                    dialog.kind === 'confirm' ? resolveGuardConfirm(false) : resolveGuardPrompt(null)
                  }
                  className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {dialog.cancelLabel ?? 'Cancel'}
                </button>

                {dialog.kind === 'confirm' ? (
                  <button
                    type="button"
                    onClick={() => resolveGuardConfirm(true)}
                    className="btn-tactile px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
                    style={{
                      backgroundColor: dialogAccent.btnBg,
                      color: dialogAccent.btnText,
                    }}
                  >
                    {dialog.confirmLabel ?? 'Confirm'}
                  </button>
                ) : (
                  <button
                    type="submit"
                    form="martsa-guard-prompt-form"
                    disabled={!dialog.allowEmpty && !promptValue.trim()}
                    className="btn-tactile px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-40"
                    style={{
                      backgroundColor: dialogAccent.btnBg,
                      color: dialogAccent.btnText,
                    }}
                  >
                    {dialog.confirmLabel ?? 'Continue'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
