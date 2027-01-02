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
      className="pointer-events-auto absolute bottom-0 right-0 w-80 max-w-[calc(100vw-2rem)] rounded-xl border shadow-lg overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text-primary)',
        transform: `translateY(${-offsetY}px) scale(${scale})`,
        transformOrigin: 'bottom right',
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
      {/* 1. Sonner-Style Stacked Action Notifiers (Bottom-Right above Set Strip — Never Covers Save/Cancel or Top Tools!) */}
      {snap.notices.length > 0 && (
        <div
          onMouseEnter={() => setStackHovered(true)}
          onMouseLeave={() => setStackHovered(false)}
          className="pointer-events-none fixed bottom-16 right-4 z-[70] w-80 h-64"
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

      {/* 2. Architectural Field-Command Confirmation / Input Sheet (Anti-AI-Slop Swiss Hardware Style) */}
      {dialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="martsa-guard-title"
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          onClick={() =>
            dialog.kind === 'confirm' ? resolveGuardConfirm(false) : resolveGuardPrompt(null)
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-md border overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
              boxShadow: '6px 6px 0px rgba(9, 9, 11, 0.28)',
              animation: 'martsaGuardPop 140ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Top Structural Status Strip */}
            <div
              className="px-4 py-2.5 border-b flex items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
                borderTop: `3px solid ${dialogAccent.stripe}`,
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-[2px] shrink-0"
                  style={{ backgroundColor: dialogAccent.stripe }}
                />
                <span
                  className="font-mono-meta text-[10px] font-extrabold uppercase tracking-[0.14em] truncate"
                  style={{ color: dialogAccent.badgeText }}
                >
                  MARTSA // {dialog.tag}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  dialog.kind === 'confirm' ? resolveGuardConfirm(false) : resolveGuardPrompt(null)
                }
                aria-label="Close dialog"
                className="px-1.5 py-0.5 rounded-[4px] border font-mono-meta text-[9px] font-bold uppercase tracking-wider opacity-70 hover:opacity-100 cursor-pointer shrink-0 flex items-center gap-1"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span>ESC</span>
                <X className="w-3 h-3" />
              </button>
            </div>

            {/* Clean Editorial Body */}
            <div className="px-5 py-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 shrink-0">
                  <ToneIcon tone={dialogTone} isPrompt={dialog.kind === 'prompt'} />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <h3
                    id="martsa-guard-title"
                    className="font-display text-[15px] font-black tracking-tight leading-snug"
                  >
                    {dialog.title}
                  </h3>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {dialog.description}
                  </p>
                </div>
              </div>

              {/* Structured Impact Receipt */}
              {dialog.kind === 'confirm' && dialog.impact && (
                <div
                  className="px-3 py-2 rounded-[4px] border-l-2 border font-mono-meta text-[10px] leading-relaxed"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderLeftColor: dialogAccent.stripe,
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
                    className="w-full px-3 py-2 rounded-[4px] border text-xs font-medium outline-none bg-transparent focus:border-[var(--accent-color)]"
                    style={{ borderColor: 'var(--border-strong)' }}
                  />
                </form>
              )}
            </div>

            {/* Grounded Action Footer Rail */}
            <div
              className="px-4 py-2.5 border-t flex items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <span
                className="font-mono-meta text-[9px] uppercase tracking-wider hidden sm:inline"
                style={{ color: 'var(--text-secondary)' }}
              >
                SAFE ACTION · AUTO-SAVED
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() =>
                    dialog.kind === 'confirm' ? resolveGuardConfirm(false) : resolveGuardPrompt(null)
                  }
                  className="px-3 py-1.5 rounded-[4px] border text-xs font-bold cursor-pointer hover:opacity-80 transition-opacity"
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {dialog.cancelLabel ?? 'Cancel'}
                </button>

                {dialog.kind === 'confirm' ? (
                  <button
                    type="button"
                    onClick={() => resolveGuardConfirm(true)}
                    className="px-3.5 py-1.5 rounded-[4px] border text-xs font-extrabold cursor-pointer transition-transform active:translate-y-[1px]"
                    style={{
                      backgroundColor: dialogAccent.btnBg,
                      borderColor: dialogAccent.stripe,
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
                    className="px-3.5 py-1.5 rounded-[4px] border text-xs font-extrabold cursor-pointer transition-transform active:translate-y-[1px] disabled:opacity-40"
                    style={{
                      backgroundColor: dialogAccent.btnBg,
                      borderColor: dialogAccent.stripe,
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
