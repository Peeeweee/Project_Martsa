export type GuardTone = 'danger' | 'warning' | 'info' | 'success';

export interface GuardConfirmOptions {
  /** Monospace receipt tag, e.g. "DELETE SET", "ARCHIVE DRILL", "REMOVE MUSIC" */
  tag: string;
  title: string;
  description: string;
  /** Optional concise impact line, e.g. "You can press Ctrl+Z to undo this change." */
  impact?: string;
  tone?: GuardTone;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface GuardPromptOptions {
  tag: string;
  title: string;
  description: string;
  placeholder?: string;
  defaultValue?: string;
  inputType?: 'text' | 'password';
  allowEmpty?: boolean;
  tone?: GuardTone;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface GuardNotice {
  id: string;
  tag: string;
  title: string;
  description?: string;
  tone: GuardTone;
  actionLabel?: string;
  onAction?: () => void;
  durationMs: number;
  createdAt: number;
}

interface PendingConfirm extends GuardConfirmOptions {
  kind: 'confirm';
  resolve: (accepted: boolean) => void;
}

interface PendingPrompt extends GuardPromptOptions {
  kind: 'prompt';
  resolve: (value: string | null) => void;
}

export type PendingDialog = PendingConfirm | PendingPrompt;

interface GuardState {
  dialog: PendingDialog | null;
  notices: GuardNotice[];
}

const state: GuardState = {
  dialog: null,
  notices: [],
};

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function getMartsaGuardState(): GuardState {
  return state;
}

export function subscribeMartsaGuard(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function dismissGuardNotice(id: string) {
  state.notices = state.notices.filter((n) => n.id !== id);
  emit();
}

export function resolveGuardConfirm(accepted: boolean) {
  const cur = state.dialog;
  if (!cur || cur.kind !== 'confirm') return;
  state.dialog = null;
  emit();
  cur.resolve(accepted);
}

export function resolveGuardPrompt(value: string | null) {
  const cur = state.dialog;
  if (!cur || cur.kind !== 'prompt') return;
  state.dialog = null;
  emit();
  cur.resolve(value);
}

export const martsaGuard = {
  /** Opens a tactile, anti-AI-slop Security Guard confirmation sheet and returns true if confirmed. */
  confirm(options: GuardConfirmOptions): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (state.dialog) {
        // Cancel any previous unresolved dialog cleanly
        if (state.dialog.kind === 'confirm') state.dialog.resolve(false);
        else state.dialog.resolve(null);
      }
      state.dialog = {
        kind: 'confirm',
        tone: 'danger',
        confirmLabel: 'Confirm',
        cancelLabel: 'Cancel',
        ...options,
        resolve,
      };
      emit();
    });
  },

  /** Opens an in-app tactile prompt sheet (replaces native browser window.prompt). */
  prompt(options: GuardPromptOptions): Promise<string | null> {
    return new Promise<string | null>((resolve) => {
      if (state.dialog) {
        if (state.dialog.kind === 'confirm') state.dialog.resolve(false);
        else state.dialog.resolve(null);
      }
      state.dialog = {
        kind: 'prompt',
        tone: 'info',
        inputType: 'text',
        confirmLabel: 'Continue',
        cancelLabel: 'Cancel',
        ...options,
        resolve,
      };
      emit();
    });
  },

  /** Fires a Sonner-style stacked tactile notification card (with optional inline Undo!). */
  notify(options: {
    tag: string;
    title: string;
    description?: string;
    tone?: GuardTone;
    actionLabel?: string;
    onAction?: () => void;
    durationMs?: number;
  }): string {
    const id = `mg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const notice: GuardNotice = {
      id,
      tag: options.tag,
      title: options.title,
      description: options.description,
      tone: options.tone ?? 'info',
      actionLabel: options.actionLabel,
      onAction: options.onAction,
      durationMs: options.durationMs ?? 3800,
      createdAt: Date.now(),
    };
    // Keep at most 4 stacked cards at once
    state.notices = [notice, ...state.notices].slice(0, 4);
    emit();
    return id;
  },
};
