/**
 * chrome.storage.local persistence shared by the workspace tab and the background worker.
 */
import type { RawToHoc, ScheduledCredentials, ScheduledPlan } from '../types/dkmh';

export const STORAGE_KEY_PLANS = 'humg_dkhp_sched_plans_v1';
const STORAGE_KEY_CRED_PREFIX = 'humg_dkhp_sched_cred_v1_';
const STORAGE_KEY_CATALOG_PREFIX = 'humg_dkhp_catalog_cache_v1_';

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

// ───────────── Plans ─────────────

export async function loadPlans(): Promise<ScheduledPlan[]> {
  if (!hasChromeStorage()) return [];
  const res = await chrome.storage.local.get([STORAGE_KEY_PLANS]);
  return (res[STORAGE_KEY_PLANS] as ScheduledPlan[]) || [];
}

export async function savePlans(plans: ScheduledPlan[]): Promise<void> {
  if (!hasChromeStorage()) return;
  await chrome.storage.local.set({ [STORAGE_KEY_PLANS]: plans });
}

// Serializes read-modify-write cycles inside one JS context (the background worker) so a heartbeat
// write can never overwrite a concurrent cancel.
let planLock: Promise<unknown> = Promise.resolve();

export function mutatePlans<T>(fn: (plans: ScheduledPlan[]) => { plans: ScheduledPlan[]; result: T }): Promise<T> {
  const run = planLock.then(async () => {
    const current = await loadPlans();
    const { plans, result } = fn(current);
    await savePlans(plans);
    return result;
  });
  planLock = run.catch(() => undefined);
  return run;
}

/** Read-modify-write of a single plan (returns the updated plan or null if it no longer exists) */
export function updatePlan(
  id: string,
  mutate: (plan: ScheduledPlan) => ScheduledPlan
): Promise<ScheduledPlan | null> {
  return mutatePlans((plans) => {
    const idx = plans.findIndex((p) => p.id === id);
    if (idx < 0) return { plans, result: null };
    const next = mutate(plans[idx]);
    const copy = [...plans];
    copy[idx] = next;
    return { plans: copy, result: next };
  });
}

// ───────────── Credentials (only while a plan is armed) ─────────────

export async function loadCredentials(scopeKey: string): Promise<ScheduledCredentials | null> {
  if (!hasChromeStorage()) return null;
  const key = STORAGE_KEY_CRED_PREFIX + scopeKey;
  const res = await chrome.storage.local.get([key]);
  return (res[key] as ScheduledCredentials) || null;
}

export async function saveCredentials(scopeKey: string, creds: ScheduledCredentials): Promise<void> {
  if (!hasChromeStorage()) return;
  await chrome.storage.local.set({ [STORAGE_KEY_CRED_PREFIX + scopeKey]: creds });
}

export async function removeCredentials(scopeKey: string): Promise<void> {
  if (!hasChromeStorage()) return;
  await chrome.storage.local.remove(STORAGE_KEY_CRED_PREFIX + scopeKey);
}

// ───────────── Catalog cache (sections list from the last open window) ─────────────

export interface CachedCatalog {
  hocKy: string;
  cachedAt: number;
  sections: RawToHoc[];
  subjectNames: Record<string, string>;
}

const RAW_KEYS: (keyof RawToHoc)[] = [
  'id_to_hoc', 'id_mon', 'ma_mon', 'ten_mon', 'nhom_to', 'to', 'so_tc', 'lop', 'ds_lop', 'ds_khoa',
  'sl_cp', 'sl_dk', 'sl_cl', 'tkb', 'lich_thi', 'gc_to_hoc', 'gc_enable', 'enable', 'is_dk', 'is_rot',
  'is_ctdt', 'is_chctdt', 'is_ctdtng2', 'is_chctdtng2',
];

function slimSection(raw: RawToHoc): RawToHoc {
  const out: Record<string, unknown> = {};
  for (const k of RAW_KEYS) {
    if (raw[k] !== undefined) out[k] = raw[k];
  }
  return out as unknown as RawToHoc;
}

export async function saveCatalogCache(
  scopeKey: string,
  catalog: Omit<CachedCatalog, 'cachedAt' | 'sections'> & { sections: RawToHoc[] }
): Promise<void> {
  if (!hasChromeStorage() || catalog.sections.length === 0) return;
  try {
    await chrome.storage.local.set({
      [STORAGE_KEY_CATALOG_PREFIX + scopeKey]: {
        hocKy: catalog.hocKy,
        subjectNames: catalog.subjectNames,
        sections: catalog.sections.map(slimSection),
        cachedAt: Date.now(),
      } satisfies CachedCatalog,
    });
  } catch {
    // Quota errors are non-fatal: the cache is a convenience
  }
}

export async function loadCatalogCache(scopeKey: string): Promise<CachedCatalog | null> {
  if (!hasChromeStorage()) return null;
  const key = STORAGE_KEY_CATALOG_PREFIX + scopeKey;
  const res = await chrome.storage.local.get([key]);
  return (res[key] as CachedCatalog) || null;
}
