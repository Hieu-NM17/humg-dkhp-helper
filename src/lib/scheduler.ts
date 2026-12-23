/**
 * Scheduled pre-registration engine (pure logic, no chrome.* / DOM access).
 *
 * Flow:
 *  1. While the portal is CLOSED the student edits a draft on the Live TKB (catalog comes from the
 *     live list, the extension's cached catalog, or at minimum the sections the school already
 *     registered automatically) and turns it into a ScheduledPlan.
 *  2. The background worker wakes up shortly before `openAt`, polls the portal until
 *     `trong_thoi_gian_dang_ky` becomes true, then runs `runPlanPass` repeatedly until every
 *     item is done or the waiting window expires.
 */
import type {
  DraftDiffItem,
  ParsedSession,
  RawKqDkmh,
  RawToHoc,
  ScheduledPlan,
  ScheduledPlanItem,
  ScheduledPlanLogEntry,
  ScheduledPlanStatus,
  ScheduledSectionRef,
} from '../types/dkmh';
import type { RegistrationState, SubmitResult } from './portalClient';
import { parseTkbHtml, sectionsConflict } from './tkbParser';

export const ACTIVE_PLAN_STATUSES: ScheduledPlanStatus[] = ['armed', 'waiting_open', 'running'];
/** Wake the runner this long before openAt (alarms may fire a little late) */
export const PRE_WAKE_MS = 90_000;
/** Run a session pre-flight check this long before openAt */
export const PREFLIGHT_MS = 10 * 60_000;
/** A runner lock older than this is considered dead */
export const RUNNER_LOCK_STALE_MS = 25_000;

export function isPlanActive(plan: Pick<ScheduledPlan, 'status'>): boolean {
  return ACTIVE_PLAN_STATUSES.includes(plan.status);
}

/** Next 06:00 local time (HUMG opens registration 06h00-22h00 each day). */
export function suggestOpenAt(now: number = Date.now(), hour = 6): number {
  const d = new Date(now);
  const candidate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, 0, 0, 0);
  if (candidate.getTime() <= now) candidate.setDate(candidate.getDate() + 1);
  return candidate.getTime();
}

function refOf(sec?: { id_to_hoc: string; nhom_to: string; to?: string }): ScheduledSectionRef | undefined {
  if (!sec) return undefined;
  return { id_to_hoc: sec.id_to_hoc, nhom_to: sec.nhom_to, to: sec.to || undefined };
}

/** Converts the Live-TKB draft diff into plan items. Out-of-slot items are kept: slots change at opening time. */
export function buildPlanItemsFromDiffs(diffs: DraftDiffItem[]): ScheduledPlanItem[] {
  const items: ScheduledPlanItem[] = [];
  for (const d of diffs) {
    const action = d.type === 'drop' ? 'drop' : d.type === 'swap' || d.type === 'watch_swap' ? 'swap' : 'add';
    items.push({
      key: `${action}-${d.subjectKey}`,
      action,
      subjectKey: d.subjectKey,
      ma_mon: d.ma_mon,
      ten_mon: d.ten_mon,
      so_tc: d.so_tc,
      target: action === 'drop' ? undefined : refOf(d.targetSection),
      previous: refOf(d.previousSection),
      status: 'pending',
      attempts: 0,
    });
  }
  return orderPlanItems(items);
}

/**
 * Manual item when the catalog is unknown (portal closed, no cache): the student types the subject
 * code + group number published by the school; resolved against the live list at opening time.
 */
export function buildManualPlanItem(params: {
  ma_mon: string;
  nhom_to: string;
  to?: string;
  ten_mon?: string;
  registered: { ma_mon: string; id_to_hoc: string; nhom_to: string; to?: string; ten_mon?: string; so_tc_num?: number }[];
}): ScheduledPlanItem {
  const ma = params.ma_mon.trim();
  const nhom = params.nhom_to.trim();
  const existing = params.registered.find((r) => r.ma_mon === ma);
  const action = existing ? 'swap' : 'add';
  return {
    key: `${action}-${ma}`,
    action,
    subjectKey: ma,
    ma_mon: ma,
    ten_mon: params.ten_mon || existing?.ten_mon || ma,
    so_tc: existing?.so_tc_num || 0,
    target: { nhom_to: nhom, to: params.to?.trim() || undefined },
    previous: existing ? { id_to_hoc: existing.id_to_hoc, nhom_to: existing.nhom_to, to: existing.to } : undefined,
    status: 'pending',
    attempts: 0,
  };
}

const ACTION_ORDER: Record<ScheduledPlanItem['action'], number> = { drop: 0, swap: 1, add: 2 };

/**
 * Execution order: drops first (free credits / time slots), then swaps (the portal replaces the old
 * group of the same subject only when the new one is saved), then brand-new subjects.
 */
export function orderPlanItems(items: ScheduledPlanItem[]): ScheduledPlanItem[] {
  return [...items].sort((a, b) => ACTION_ORDER[a.action] - ACTION_ORDER[b.action]);
}

function normNhom(v?: string): string {
  return String(v ?? '').trim().replace(/^0+(?=\d)/, '').toLowerCase();
}

export function resolveSection(
  ref: ScheduledSectionRef | undefined,
  maMon: string,
  sections: RawToHoc[]
): RawToHoc | null {
  if (!ref) return null;
  if (ref.id_to_hoc) {
    const byId = sections.find((s) => s.id_to_hoc === ref.id_to_hoc);
    if (byId) return byId;
  }
  const candidates = sections.filter(
    (s) => s.ma_mon === maMon && normNhom(s.nhom_to) === normNhom(ref.nhom_to)
  );
  if (candidates.length === 0) return null;
  if (ref.to) {
    const withTo = candidates.find((s) => normNhom(s.to) === normNhom(ref.to));
    if (withTo) return withTo;
  }
  return candidates[0];
}

function findRegisteredForItem(item: ScheduledPlanItem, registered: RawKqDkmh[]): RawKqDkmh | undefined {
  if (item.previous?.id_to_hoc) {
    const byId = registered.find((r) => r.to_hoc.id_to_hoc === item.previous!.id_to_hoc);
    if (byId) return byId;
  }
  return registered.find((r) => r.to_hoc.ma_mon === item.ma_mon);
}

function refFromRaw(sec: RawToHoc): ScheduledSectionRef {
  return { id_to_hoc: sec.id_to_hoc, nhom_to: sec.nhom_to, to: sec.to || undefined };
}

/** Parses group strings like "03, 5 ; 07/2" into refs ("07/2" = group 07, sub-group 2) */
export function parseFallbackGroups(input: string): ScheduledSectionRef[] {
  return input
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((tok) => {
      const [nhom, to] = tok.split('/');
      return { nhom_to: nhom, to: to || undefined };
    });
}

function resolveExplicitFallbacks(item: ScheduledPlanItem, sections: RawToHoc[]): RawToHoc[] {
  if (!item.fallbackMode || item.fallbackMode === 'none') return [];
  const out: RawToHoc[] = [];
  for (const ref of item.fallbacks || []) {
    const s = resolveSection(ref, item.ma_mon, sections);
    if (s && !out.some((o) => o.id_to_hoc === s.id_to_hoc)) out.push(s);
  }
  return out;
}

const sessionCache = new Map<string, ParsedSession[]>();
function sessionsOf(sec: RawToHoc): ParsedSession[] {
  const key = `${sec.id_to_hoc}|${sec.tkb || ''}`;
  let s = sessionCache.get(key);
  if (!s) {
    s = parseTkbHtml(sec.tkb).sessions;
    if (sessionCache.size > 5000) sessionCache.clear();
    sessionCache.set(key, s);
  }
  return s;
}

/**
 * Sections the student is expected to hold after the plan finishes, excluding `item`'s own subject:
 * current registrations minus pending drops / pending changes, plus the main targets of other pending changes.
 */
export function plannedOtherSections(
  item: ScheduledPlanItem,
  plan: ScheduledPlan,
  sections: RawToHoc[],
  registered: RawKqDkmh[]
): RawToHoc[] {
  const pendingDrop = new Set(
    plan.items.filter((i) => i.action === 'drop' && i.status === 'pending').map((i) => i.ma_mon)
  );
  const pendingChange = new Map(
    plan.items
      .filter((i) => i.action !== 'drop' && i.status === 'pending' && i.key !== item.key)
      .map((i) => [i.ma_mon, i] as const)
  );
  const out: RawToHoc[] = [];
  for (const r of registered) {
    const ma = r.to_hoc.ma_mon;
    if (ma === item.ma_mon || pendingDrop.has(ma) || pendingChange.has(ma)) continue;
    out.push(r.to_hoc);
  }
  for (const [ma, other] of pendingChange) {
    if (ma === item.ma_mon) continue;
    const t = resolveSection(other.target, ma, sections);
    if (t) out.push(t);
  }
  return out;
}

/**
 * Backup groups to try (in order) when the main target cannot be registered:
 * explicit list first, then (mode 'auto') every other open group of the subject with seats that does not
 * clash with the planned timetable, most free seats first. The currently held group is never a candidate.
 */
export function findFallbackCandidates(
  item: ScheduledPlanItem,
  plan: ScheduledPlan,
  sections: RawToHoc[],
  registered: RawKqDkmh[],
  primary: RawToHoc | null
): RawToHoc[] {
  const mode = item.fallbackMode || 'none';
  if (mode === 'none') return [];
  const excluded = new Set<string>();
  if (primary) excluded.add(primary.id_to_hoc);
  const held = registered.find((r) => r.to_hoc.ma_mon === item.ma_mon);
  if (held) excluded.add(held.to_hoc.id_to_hoc);
  if (item.previous?.id_to_hoc) excluded.add(item.previous.id_to_hoc);

  const out: RawToHoc[] = [];
  for (const s of resolveExplicitFallbacks(item, sections)) {
    if (excluded.has(s.id_to_hoc)) continue;
    excluded.add(s.id_to_hoc);
    out.push(s);
  }
  if (mode !== 'auto') return out;

  const others = plannedOtherSections(item, plan, sections, registered);
  const otherSessions = others.flatMap(sessionsOf);
  const auto = sections
    .filter(
      (s) =>
        s.ma_mon === item.ma_mon &&
        !excluded.has(s.id_to_hoc) &&
        s.enable !== false &&
        Number(s.sl_cl) > 0
    )
    .filter((s) => {
      const ss = sessionsOf(s);
      // Unparseable timetable -> cannot prove there is no clash -> skip for automatic choice
      if (ss.length === 0) return false;
      return !sectionsConflict(ss, otherSessions);
    })
    .sort((a, b) => Number(b.sl_cl) - Number(a.sl_cl));
  return [...out, ...auto];
}

export interface PlanPassDeps {
  loadState: () => Promise<RegistrationState>;
  submit: (idToHoc: string, isChecked: boolean) => Promise<SubmitResult>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

function pushLog(plan: ScheduledPlan, text: string, level: ScheduledPlanLogEntry['level'], at: number) {
  plan.log = [...plan.log, { at, text, level }].slice(-80);
  plan.lastMessage = text;
}

function finalizeStatus(plan: ScheduledPlan): ScheduledPlanStatus {
  const done = plan.items.every((i) => i.status !== 'pending');
  if (!done) return plan.status;
  const ok = plan.items.filter((i) => i.status === 'success' || i.status === 'skipped').length;
  if (ok === plan.items.length) return 'completed';
  if (ok === 0) return 'failed';
  return 'partial';
}

/**
 * One pass over the plan. Returns a NEW plan object (input is not mutated).
 * - Portal closed  -> status 'waiting_open' (caller keeps polling until the window expires)
 * - Portal open    -> executes every pending item once, retrying later for full / transient cases
 */
export async function runPlanPass(input: ScheduledPlan, deps: PlanPassDeps): Promise<ScheduledPlan> {
  const plan: ScheduledPlan = { ...input, items: input.items.map((i) => ({ ...i })), log: [...input.log] };
  const now = deps.now();
  plan.lastCheckAt = now;

  let state: RegistrationState;
  try {
    state = await deps.loadState();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Không tải được trạng thái cổng đăng ký';
    pushLog(plan, `Lỗi khi kiểm tra cổng: ${msg}`, 'error', now);
    if (plan.status === 'armed') plan.status = 'waiting_open';
    return plan;
  }

  if (!state.open) {
    if (plan.status !== 'waiting_open') {
      pushLog(
        plan,
        `Cổng chưa mở${state.message ? ` (${state.message})` : ''} \u2014 tiếp tục chờ...`,
        'info',
        now
      );
    } else {
      plan.lastMessage = `Cổng chưa mở${state.message ? ` (${state.message})` : ''} \u2014 đang chờ...`;
    }
    plan.status = 'waiting_open';
    return plan;
  }

  if (plan.status !== 'running') {
    plan.status = 'running';
    plan.startedAt = plan.startedAt ?? now;
    pushLog(plan, `Cổng đã mở (${state.sections.length} nhóm học phần). Bắt đầu thực hiện kế hoạch.`, 'success', now);
  }

  let registered = [...state.registered];
  const minGapMs = Math.max(350, (state.rateLimitMinIntervalSec || 0) * 1000 + 150);
  let first = true;

  for (const item of orderPlanItems(plan.items)) {
    if (item.status !== 'pending') continue;
    const live = plan.items.find((x) => x.key === item.key)!;
    const at = deps.now();

    if (live.action === 'drop') {
      const reg = findRegisteredForItem(live, registered);
      if (reg?.to_hoc.ten_mon && live.ten_mon === live.ma_mon) live.ten_mon = reg.to_hoc.ten_mon;
      if (!reg) {
        live.status = 'skipped';
        live.message = 'Môn này không còn trong kết quả đăng ký \u2014 bỏ qua.';
        live.doneAt = at;
        pushLog(plan, `${live.ten_mon}: ${live.message}`, 'info', at);
        continue;
      }
      if (!reg.enable_xoa) {
        live.status = 'failed';
        live.message = reg.dien_giai_enable_xoa || 'Cổng không cho phép hủy môn này.';
        live.doneAt = at;
        pushLog(plan, `${live.ten_mon}: ${live.message}`, 'error', at);
        continue;
      }
      if (!first) await deps.sleep(minGapMs);
      first = false;
      live.attempts++;
      const res = await deps.submit(reg.to_hoc.id_to_hoc, false);
      applyResult(plan, live, res, deps.now());
      if (res.success) registered = registered.filter((r) => r.to_hoc.id_to_hoc !== reg.to_hoc.id_to_hoc);
      continue;
    }

    const primary = resolveSection(live.target, live.ma_mon, state.sections);
    const nameSrc = primary || state.sections.find((s) => s.ma_mon === live.ma_mon);
    if (nameSrc?.ten_mon && (!live.ten_mon || live.ten_mon === live.ma_mon)) live.ten_mon = nameSrc.ten_mon;
    if (state.subjectNames[live.ma_mon] && live.ten_mon === live.ma_mon) live.ten_mon = state.subjectNames[live.ma_mon];

    // Already holding the main target (or one of the explicit backups) -> nothing to do
    const explicitBackups = resolveExplicitFallbacks(live, state.sections);
    const regForSubject = registered.find((r) => r.to_hoc.ma_mon === live.ma_mon);
    const heldTarget =
      (primary && (primary.is_dk || regForSubject?.to_hoc.id_to_hoc === primary.id_to_hoc) && primary) ||
      explicitBackups.find((s) => regForSubject?.to_hoc.id_to_hoc === s.id_to_hoc);
    if (heldTarget) {
      live.status = 'skipped';
      live.message = `Đã có sẵn nhóm ${heldTarget.nhom_to} trong kết quả đăng ký.`;
      live.usedSection = { ...refFromRaw(heldTarget), isFallback: heldTarget !== primary };
      live.doneAt = at;
      pushLog(plan, `${live.ten_mon}: ${live.message}`, 'info', at);
      continue;
    }

    const candidates: { sec: RawToHoc; isFallback: boolean }[] = [];
    if (primary) candidates.push({ sec: primary, isFallback: false });
    for (const sec of findFallbackCandidates(live, plan, state.sections, registered, primary)) {
      candidates.push({ sec, isFallback: true });
    }

    const notes: string[] = [];
    if (!primary) notes.push(`không thấy nhóm chính N${live.target?.nhom_to ?? '?'}`);
    let succeeded = false;
    let lastRes: SubmitResult | null = null;
    for (const c of candidates) {
      if (Number(c.sec.sl_cl) <= 0) {
        notes.push(`N${c.sec.nhom_to} hết chỗ (${c.sec.sl_dk}/${c.sec.sl_cp})`);
        continue;
      }
      if (!first) await deps.sleep(minGapMs);
      first = false;
      const res = await deps.submit(c.sec.id_to_hoc, true);
      lastRes = res;
      if (res.success) {
        succeeded = true;
        live.attempts++;
        live.usedSection = { ...refFromRaw(c.sec), isFallback: c.isFallback };
        applyResult(
          plan,
          live,
          c.isFallback
            ? {
                ...res,
                message: `Dùng nhóm dự phòng N${c.sec.nhom_to}${notes.length ? ` (${notes.join('; ')})` : ''} · ${res.message}`,
              }
            : res,
          deps.now()
        );
        registered = registered.filter((r) => r.to_hoc.ma_mon !== live.ma_mon);
        registered.push({
          id_kqdk: 'local',
          ngay_dang_ky: new Date().toISOString(),
          enable_xoa: true,
          to_hoc: c.sec,
        });
        break;
      }
      notes.push(`N${c.sec.nhom_to}: ${res.message}`);
      if (res.requiresOtp) break;
    }
    if (succeeded) continue;

    live.attempts++;
    live.message = `${notes.join('; ') || 'Không có nhóm phù hợp'} — sẽ thử lại.`;
    // Business errors (trùng lịch, vượt tín chỉ...) get a few retries; full / missing groups use the plan limit
    const limit =
      lastRes && !lastRes.success && !lastRes.transient
        ? Math.min(plan.maxAttemptsPerItem, 3)
        : plan.maxAttemptsPerItem;
    if (lastRes?.requiresOtp || live.attempts >= limit) {
      live.status = 'failed';
      live.doneAt = at;
      live.message = `Thất bại sau ${live.attempts} lần: ${notes.join('; ') || 'không có nhóm phù hợp'}`;
      pushLog(plan, `${live.ten_mon}: ${live.message}`, 'error', at);
    } else if (live.attempts === 1) {
      pushLog(plan, `${live.ten_mon}: ${live.message}`, 'info', at);
    }
  }

  plan.status = finalizeStatus(plan);
  if (!isPlanActive(plan)) {
    plan.completedAt = deps.now();
    const ok = plan.items.filter((i) => i.status === 'success').length;
    const skipped = plan.items.filter((i) => i.status === 'skipped').length;
    const failed = plan.items.filter((i) => i.status === 'failed').length;
    pushLog(
      plan,
      `Hoàn tất: ${ok} thành công, ${skipped} bỏ qua, ${failed} thất bại.`,
      failed > 0 ? 'error' : 'success',
      plan.completedAt
    );
  }
  return plan;
}

function applyResult(plan: ScheduledPlan, item: ScheduledPlanItem, res: SubmitResult, at: number) {
  const verb = item.action === 'drop' ? 'Hủy' : item.action === 'swap' ? 'Đổi nhóm' : 'Đăng ký';
  if (res.success) {
    item.status = 'success';
    item.doneAt = at;
    item.message = res.prerequisiteWarning ? `${res.message} \u00b7 ${res.prerequisiteWarning}` : res.message;
    pushLog(plan, `${verb} ${item.ten_mon} (${item.ma_mon}${item.usedSection || item.target ? ` - N${(item.usedSection || item.target)!.nhom_to}` : ''}): ${item.message}`, 'success', at);
    return;
  }
  item.message = res.message;
  // Business errors (trùng lịch, vượt tín chỉ, ...) get a few retries because earlier drops/swaps in
  // the same plan may free the conflict; transport errors retry up to the plan limit.
  const limit = res.transient ? plan.maxAttemptsPerItem : Math.min(plan.maxAttemptsPerItem, 3);
  if (res.requiresOtp || item.attempts >= limit) {
    item.status = 'failed';
    item.doneAt = at;
    pushLog(plan, `${verb} ${item.ten_mon} thất bại: ${res.message}`, 'error', at);
  } else {
    pushLog(plan, `${verb} ${item.ten_mon} chưa được (${res.message}) \u2014 sẽ thử lại.`, 'info', at);
  }
}

/** Whether the plan's waiting window has elapsed */
export function isWindowExpired(plan: ScheduledPlan, now: number): boolean {
  return now > plan.openAt + plan.waitWindowMin * 60_000;
}

/** Marks remaining pending items when the window expires */
export function expirePlan(input: ScheduledPlan, now: number): ScheduledPlan {
  const plan: ScheduledPlan = { ...input, items: input.items.map((i) => ({ ...i })), log: [...input.log] };
  for (const it of plan.items) {
    if (it.status === 'pending') {
      it.status = 'failed';
      it.doneAt = now;
      it.message = it.message || 'Hết thời gian chờ cổng mở.';
    }
  }
  const anyOk = plan.items.some((i) => i.status === 'success');
  plan.status = plan.status === 'waiting_open' || plan.status === 'armed' ? 'expired' : anyOk ? 'partial' : 'failed';
  plan.completedAt = now;
  pushLog(plan, `Hết thời gian chờ (${plan.waitWindowMin} phút sau giờ hẹn).`, 'error', now);
  return plan;
}

/** Polling cadence while waiting for the portal to open */
export function nextPollDelayMs(plan: ScheduledPlan, now: number, rateLimitSec = 0): number {
  const sinceOpen = now - plan.openAt;
  const base = sinceOpen < 3 * 60_000 ? 2_000 : sinceOpen < 15 * 60_000 ? 5_000 : 10_000;
  const jitter = Math.floor(Math.random() * 600);
  return Math.max(base, rateLimitSec * 1000 + 200) + jitter;
}
