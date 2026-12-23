import type { DraftChoices, TemplateWatchBundle, WatchedSlotItem } from '../types/dkmh';

const STORAGE_KEY_DRAFT = 'humg_dkhp_draft_v1';
const STORAGE_KEY_WATCHERS = 'humg_dkhp_watchers_v1';
const STORAGE_KEY_BUNDLES = 'humg_dkhp_template_bundles_v1';
const STORAGE_KEY_THEME = 'humg_dkhp_bs_theme_v1';

export type BsColorMode = 'light' | 'dark';

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

export async function loadThemePreference(): Promise<BsColorMode> {
  if (hasChromeStorage()) {
    const res = await chrome.storage.local.get([STORAGE_KEY_THEME]);
    return res[STORAGE_KEY_THEME] === 'dark' ? 'dark' : 'light';
  }
  try {
    return localStorage.getItem(STORAGE_KEY_THEME) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export async function saveThemePreference(mode: BsColorMode): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [STORAGE_KEY_THEME]: mode });
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY_THEME, mode);
  } catch {
    // ignore
  }
}

export async function loadPersistedState(scopeKey: string): Promise<{
  draftChoices: DraftChoices;
  watchedItems: WatchedSlotItem[];
  watchBundles: TemplateWatchBundle[];
}> {
  const draftKey = `${STORAGE_KEY_DRAFT}_${scopeKey}`;
  const watchKey = `${STORAGE_KEY_WATCHERS}_${scopeKey}`;
  const bundleKey = `${STORAGE_KEY_BUNDLES}_${scopeKey}`;
  if (hasChromeStorage()) {
    const res = await chrome.storage.local.get([draftKey, watchKey, bundleKey]);
    return {
      draftChoices: (res[draftKey] as DraftChoices) || {},
      watchedItems: (res[watchKey] as WatchedSlotItem[]) || [],
      watchBundles: (res[bundleKey] as TemplateWatchBundle[]) || [],
    };
  }
  try {
    const d = localStorage.getItem(draftKey);
    const w = localStorage.getItem(watchKey);
    const b = localStorage.getItem(bundleKey);
    return {
      draftChoices: d ? JSON.parse(d) : {},
      watchedItems: w ? JSON.parse(w) : [],
      watchBundles: b ? JSON.parse(b) : [],
    };
  } catch {
    return { draftChoices: {}, watchedItems: [], watchBundles: [] };
  }
}

export async function saveWatchBundles(
  scopeKey: string,
  watchBundles: TemplateWatchBundle[]
): Promise<void> {
  const bundleKey = `${STORAGE_KEY_BUNDLES}_${scopeKey}`;
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [bundleKey]: watchBundles });
    return;
  }
  try {
    localStorage.setItem(bundleKey, JSON.stringify(watchBundles));
  } catch {
    // ignore quota errors
  }
}

export async function saveDraftChoices(scopeKey: string, draftChoices: DraftChoices): Promise<void> {
  const draftKey = `${STORAGE_KEY_DRAFT}_${scopeKey}`;
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [draftKey]: draftChoices });
    return;
  }
  try {
    localStorage.setItem(draftKey, JSON.stringify(draftChoices));
  } catch {
    // ignore quota errors
  }
}

export async function saveWatchedItems(scopeKey: string, watchedItems: WatchedSlotItem[]): Promise<void> {
  const watchKey = `${STORAGE_KEY_WATCHERS}_${scopeKey}`;
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [watchKey]: watchedItems });
    return;
  }
  try {
    localStorage.setItem(watchKey, JSON.stringify(watchedItems));
  } catch {
    // ignore quota errors
  }
}

export function notifyDesktop(title: string, message: string): void {
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      chrome.runtime.sendMessage({
        type: 'HUMG_NOTIFY',
        title,
        message,
      });
      return;
    } catch {
      // fallback below
    }
  }
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    new Notification(title, { body: message });
  }
}

export function playAlertChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [587.33, 880]; // D5 -> A5 pleasant alert chime
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.27);
    });
  } catch {
    // Ignore autoplay restriction
  }
}
