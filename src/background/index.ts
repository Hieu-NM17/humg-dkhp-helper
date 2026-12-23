/// <reference types="chrome" />

import type { ScheduledCredentials, ScheduledPlan } from '../types/dkmh';
import { createPortalClient, getUserNameFromCredentials } from '../lib/portalClient';
import {
  expirePlan,
  isPlanActive,
  isWindowExpired,
  nextPollDelayMs,
  PRE_WAKE_MS,
  PREFLIGHT_MS,
  RUNNER_LOCK_STALE_MS,
  runPlanPass,
} from '../lib/scheduler';
import {
  loadCredentials,
  loadPlans,
  mutatePlans,
  removeCredentials,
  saveCredentials,
  updatePlan,
} from '../lib/scheduleStore';

const SESSION_SNAPSHOT_KEY = 'humg_bridge_session_v1';
const HUMG_URL_PATTERN = 'https://daotaodaihoc.humg.edu.vn/*';

export interface HumgSessionSnapshot {
  currentUserRaw?: string | null;
  currentUserInfoRaw?: string | null;
  idpc?: string | null;
  settingDangNhapRaw?: string | null;
  nganh?: string | null;
  capturedAt: number;
}

async function saveSessionSnapshot(snapshot: HumgSessionSnapshot): Promise<void> {
  try {
    if (chrome.storage?.session) {
      await chrome.storage.session.set({ [SESSION_SNAPSHOT_KEY]: snapshot });
    }
  } catch {
    // Ignore storage session errors
  }
}

async function getStoredSessionSnapshot(): Promise<HumgSessionSnapshot | null> {
  try {
    if (!chrome.storage?.session) return null;
    const res = await chrome.storage.session.get([SESSION_SNAPSHOT_KEY]);
    return (res[SESSION_SNAPSHOT_KEY] as HumgSessionSnapshot) || null;
  } catch {
    return null;
  }
}

async function pullFreshSessionFromPortalTab(): Promise<HumgSessionSnapshot | null> {
  try {
    const tabs = await chrome.tabs.query({ url: HUMG_URL_PATTERN });
    for (const tab of tabs) {
      if (tab.id === undefined) continue;
      try {
        const response = (await chrome.tabs.sendMessage(tab.id, {
          type: 'HUMG_GET_SESSION',
        })) as { snapshot?: HumgSessionSnapshot } | undefined;
        if (response?.snapshot?.currentUserRaw) {
          await saveSessionSnapshot(response.snapshot);
          return response.snapshot;
        }
      } catch {
        // Tab might still be loading or content script not injected yet
      }
    }
  } catch {
    // Ignore query errors
  }
  return getStoredSessionSnapshot();
}

async function openOrFocusWorkspaceTab(): Promise<void> {
  await pullFreshSessionFromPortalTab();

  const workspaceUrl = chrome.runtime.getURL('workspace.html');
  const existing = await chrome.tabs.query({ url: workspaceUrl });
  if (existing.length > 0 && existing[0].id !== undefined) {
    await chrome.tabs.update(existing[0].id, { active: true });
    if (existing[0].windowId !== undefined) {
      await chrome.windows.update(existing[0].windowId, { focused: true }).catch(() => {});
    }
    return;
  }

  await chrome.tabs.create({ url: workspaceUrl, active: true });
}

async function focusOrOpenHumgPortalTab(): Promise<void> {
  const tabs = await chrome.tabs.query({ url: HUMG_URL_PATTERN });
  if (tabs.length > 0 && tabs[0].id !== undefined) {
    await chrome.tabs.update(tabs[0].id, { active: true });
    if (tabs[0].windowId !== undefined) {
      await chrome.windows.update(tabs[0].windowId, { focused: true }).catch(() => {});
    }
    return;
  }
  await chrome.tabs.create({
    url: 'https://daotaodaihoc.humg.edu.vn/#/dangkymonhoc',
    active: true,
  });
}

chrome.action.onClicked.addListener(() => {
  openOrFocusWorkspaceTab().catch(() => {});
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'HUMG_NOTIFY') {
    try {
      chrome.notifications.create(
        {
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icons/icon128.png'),
          title: msg.title || 'HUMG ĐKHP Thông Minh',
          message: msg.message || '',
          priority: 2,
        },
        () => {
          void chrome.runtime.lastError;
        }
      );
    } catch {
      // Ignore notification errors
    }
    sendResponse({ ok: true });
    return true;
  }

  if (msg?.type === 'HUMG_SYNC_SESSION' && msg.snapshot) {
    saveSessionSnapshot(msg.snapshot as HumgSessionSnapshot)
      .then(() => refreshArmedCredentials(msg.snapshot as HumgSessionSnapshot))
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'HUMG_SCHED_ARM' && msg.plan && msg.credentials) {
    armPlan(msg.plan as ScheduledPlan, msg.credentials as ScheduledCredentials)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (msg?.type === 'HUMG_SCHED_CANCEL' && msg.id) {
    cancelPlan(String(msg.id))
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'HUMG_SCHED_REMOVE' && msg.id) {
    removePlan(String(msg.id))
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'HUMG_SCHED_RUN_NOW' && msg.id) {
    updatePlan(String(msg.id), (p) => ({ ...p, openAt: Math.min(p.openAt, Date.now()) }))
      .then(() => driveDuePlans())
      .catch(() => {});
    sendResponse({ ok: true });
    return true;
  }

  if (msg?.type === 'HUMG_REQUEST_SESSION') {
    pullFreshSessionFromPortalTab()
      .then((snapshot) => sendResponse({ snapshot }))
      .catch(() => sendResponse({ snapshot: null }));
    return true;
  }

  if (msg?.type === 'HUMG_UPDATE_TOKEN_IN_PORTAL' && msg.currentUserRaw) {
    chrome.tabs
      .query({ url: HUMG_URL_PATTERN })
      .then((tabs) => {
        for (const tab of tabs) {
          if (tab.id !== undefined) {
            chrome.tabs
              .sendMessage(tab.id, {
                type: 'HUMG_SET_CURRENT_USER',
                currentUserRaw: msg.currentUserRaw,
              })
              .catch(() => {});
          }
        }
        sendResponse({ ok: true });
      })
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'HUMG_OPEN_WORKSPACE') {
    const saveFirst = msg.snapshot
      ? saveSessionSnapshot(msg.snapshot as HumgSessionSnapshot)
      : Promise.resolve();
    saveFirst
      .then(() => openOrFocusWorkspaceTab())
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'HUMG_FOCUS_PORTAL') {
    focusOrOpenHumgPortalTab()
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  return false;
});

chrome.notifications.onClicked.addListener(() => {
  openOrFocusWorkspaceTab().catch(() => {});
});

// ───────────────────────── Scheduled pre-registration runner ─────────────────────────

const ALARM_WAKE_PREFIX = 'humg-sched-wake-';
const ALARM_PREFLIGHT_PREFIX = 'humg-sched-pre-';
const ALARM_HEARTBEAT = 'humg-sched-heartbeat';
const runningLoops = new Set<string>();

function notify(title: string, message: string): void {
  try {
    chrome.notifications.create(
      {
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/icon128.png'),
        title,
        message,
        priority: 2,
        requireInteraction: true,
      },
      () => void chrome.runtime.lastError
    );
  } catch {
    // ignore
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Sleeps in short chunks while touching chrome.storage so the MV3 worker is not considered idle */
async function keepAliveSleep(ms: number, planId: string): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await sleep(Math.min(10_000, Math.max(0, end - Date.now())));
    await updatePlan(planId, (p) => ({ ...p, runnerHeartbeatAt: Date.now() })).catch(() => null);
  }
}

async function scheduleAlarmsForPlans(): Promise<void> {
  const plans = await loadPlans();
  const active = plans.filter(isPlanActive);
  const now = Date.now();
  for (const p of active) {
    const wakeAt = Math.max(now + 1_000, p.openAt - PRE_WAKE_MS);
    await chrome.alarms.create(ALARM_WAKE_PREFIX + p.id, { when: wakeAt });
    if (p.openAt - PREFLIGHT_MS > now) {
      await chrome.alarms.create(ALARM_PREFLIGHT_PREFIX + p.id, { when: p.openAt - PREFLIGHT_MS });
    }
  }
  if (active.length > 0) {
    await chrome.alarms.create(ALARM_HEARTBEAT, { periodInMinutes: 1 });
  } else {
    await chrome.alarms.clear(ALARM_HEARTBEAT);
  }
}

async function cleanupCredentials(): Promise<void> {
  const plans = await loadPlans();
  const scopes = new Set(plans.map((p) => p.scopeKey));
  for (const scope of scopes) {
    if (!plans.some((p) => p.scopeKey === scope && isPlanActive(p))) {
      await removeCredentials(scope);
    }
  }
}

async function armPlan(plan: ScheduledPlan, credentials: ScheduledCredentials): Promise<void> {
  if (!plan.authorizedAt) throw new Error('Kế hoạch chưa được xác nhận ủy quyền.');
  const credUser = getUserNameFromCredentials(credentials);
  if (!credUser || credUser !== plan.scopeKey) {
    throw new Error('Phiên đăng nhập không khớp với mã sinh viên của kế hoạch.');
  }
  await saveCredentials(plan.scopeKey, { ...credentials, savedAt: Date.now() });
  const now = Date.now();
  await mutatePlans((plans) => {
    // Only one active plan per student: a newer plan replaces the older active one
    const next = plans.map((p) =>
      p.scopeKey === plan.scopeKey && isPlanActive(p) && p.id !== plan.id
        ? {
            ...p,
            status: 'cancelled' as const,
            completedAt: now,
            log: [...p.log, { at: now, text: 'Đã thay bằng kế hoạch mới.', level: 'info' as const }],
          }
        : p
    );
    return { plans: [plan, ...next.filter((p) => p.id !== plan.id)].slice(0, 20), result: null };
  });
  await scheduleAlarmsForPlans();
  if (plan.openAt - PRE_WAKE_MS <= Date.now()) {
    void driveDuePlans();
  }
}

async function cancelPlan(id: string): Promise<void> {
  await updatePlan(id, (p) =>
    isPlanActive(p)
      ? {
          ...p,
          status: 'cancelled',
          completedAt: Date.now(),
          log: [...p.log, { at: Date.now(), text: 'Đã hủy kế hoạch theo yêu cầu.', level: 'info' }],
        }
      : p
  );
  await chrome.alarms.clear(ALARM_WAKE_PREFIX + id);
  await chrome.alarms.clear(ALARM_PREFLIGHT_PREFIX + id);
  await cleanupCredentials();
  await scheduleAlarmsForPlans();
}

async function removePlan(id: string): Promise<void> {
  const target = (await loadPlans()).find((p) => p.id === id);
  if (target && isPlanActive(target)) await cancelPlan(id);
  await mutatePlans((plans) => ({ plans: plans.filter((p) => p.id !== id), result: null }));
  await cleanupCredentials();
}

/** Keeps the stored token fresh: the portal tab re-syncs its session every 5 s */
async function refreshArmedCredentials(snapshot: HumgSessionSnapshot): Promise<void> {
  if (!snapshot?.currentUserRaw) return;
  const userName = getUserNameFromCredentials(snapshot);
  if (!userName) return;
  const plans = await loadPlans();
  if (!plans.some((p) => p.scopeKey === userName && isPlanActive(p))) return;
  const existing = await loadCredentials(userName);
  if (existing?.currentUserRaw === snapshot.currentUserRaw) return;
  await saveCredentials(userName, {
    currentUserRaw: snapshot.currentUserRaw,
    currentUserInfoRaw: snapshot.currentUserInfoRaw ?? existing?.currentUserInfoRaw ?? null,
    idpc: snapshot.idpc ?? existing?.idpc ?? null,
    nganh: snapshot.nganh ?? existing?.nganh ?? null,
    settingDangNhapRaw: snapshot.settingDangNhapRaw ?? existing?.settingDangNhapRaw ?? null,
    savedAt: Date.now(),
  });
}

function clientFor(scopeKey: string) {
  return createPortalClient({
    getCredentials: () => loadCredentials(scopeKey),
    onCredentialsRefreshed: async (creds) => {
      await saveCredentials(scopeKey, creds);
      // Push refreshed token back to open portal tabs so both stay in sync
      const tabs = await chrome.tabs.query({ url: HUMG_URL_PATTERN }).catch(() => []);
      for (const tab of tabs) {
        if (tab.id !== undefined) {
          chrome.tabs
            .sendMessage(tab.id, { type: 'HUMG_SET_CURRENT_USER', currentUserRaw: creds.currentUserRaw })
            .catch(() => {});
        }
      }
    },
  });
}

async function runPreflight(planId: string): Promise<void> {
  const plan = (await loadPlans()).find((p) => p.id === planId);
  if (!plan || !isPlanActive(plan)) return;
  const res = await clientFor(plan.scopeKey).checkSession();
  await updatePlan(planId, (p) => ({
    ...p,
    log: [
      ...p.log,
      {
        at: Date.now(),
        text: res.ok
          ? 'Kiểm tra trước giờ mở: phiên đăng nhập hợp lệ.'
          : `Kiểm tra trước giờ mở THẤT BẠI: ${res.message}`,
        level: res.ok ? ('success' as const) : ('error' as const),
      },
    ].slice(-80),
  }));
  if (!res.ok) {
    notify(
      'HUMG ĐKHP: Cần đăng nhập lại trước giờ mở cổng!',
      `${res.message} Hãy mở daotaodaihoc.humg.edu.vn và đăng nhập — extension sẽ tự cập nhật phiên cho kế hoạch.`
    );
  }
}

/** Starts a runner loop for every plan whose wake-up time has come */
async function driveDuePlans(): Promise<void> {
  const plans = await loadPlans();
  const now = Date.now();
  for (const p of plans) {
    if (!isPlanActive(p)) continue;
    if (p.openAt - PRE_WAKE_MS > now) continue;
    if (runningLoops.has(p.id)) continue;
    if (p.runnerHeartbeatAt && now - p.runnerHeartbeatAt < RUNNER_LOCK_STALE_MS) continue;
    void runPlanLoop(p.id);
  }
}

async function runPlanLoop(planId: string): Promise<void> {
  if (runningLoops.has(planId)) return;
  runningLoops.add(planId);
  try {
    let plan = await updatePlan(planId, (p) => ({ ...p, runnerHeartbeatAt: Date.now() }));
    if (!plan || !isPlanActive(plan)) return;
    if (!plan.authorizedAt) {
      await updatePlan(planId, (p) => ({ ...p, status: 'failed', lastMessage: 'Thiếu xác nhận ủy quyền.' }));
      return;
    }

    // Precise wait until the scheduled opening time
    const waitMs = plan.openAt - Date.now();
    if (waitMs > 0) await keepAliveSleep(waitMs, planId);

    const client = clientFor(plan.scopeKey);
    let rateLimitSec = 0;
    let notifiedStart = false;

    for (;;) {
      plan = (await loadPlans()).find((p) => p.id === planId) || null;
      if (!plan || !isPlanActive(plan)) return;

      if (isWindowExpired(plan, Date.now())) {
        const expired = expirePlan(plan, Date.now());
        await updatePlan(planId, (p) => (isPlanActive(p) ? { ...expired, runnerHeartbeatAt: undefined } : p));
        notify('HUMG ĐKHP: Kế hoạch hẹn giờ đã hết thời gian chờ', expired.lastMessage || '');
        return;
      }

      const next = await runPlanPass(plan, {
        loadState: async () => {
          const st = await client.loadRegistrationState();
          rateLimitSec = st.rateLimitMinIntervalSec;
          return st;
        },
        submit: (id, checked) => client.submit(id, checked),
        sleep,
        now: () => Date.now(),
      });

      // Respect a cancellation that happened while this pass was running
      const saved = await updatePlan(planId, (p) =>
        p.status === 'cancelled' ? p : { ...next, runnerHeartbeatAt: Date.now() }
      );
      if (!saved || !isPlanActive(saved)) {
        if (saved && saved.status !== 'cancelled') {
          const ok = saved.items.filter((i) => i.status === 'success').length;
          const failed = saved.items.filter((i) => i.status === 'failed').length;
          notify(
            failed === 0 ? 'HUMG ĐKHP: Đã tự đăng ký theo kế hoạch!' : 'HUMG ĐKHP: Kế hoạch hoàn tất có lỗi',
            `${ok} thành công · ${failed} thất bại. Mở tab ĐKHP Thông Minh để xem chi tiết.`
          );
        }
        return;
      }

      if (saved.status === 'running' && !notifiedStart) {
        notifiedStart = true;
        notify('HUMG ĐKHP: Cổng đã mở — đang tự đăng ký', saved.label);
      }

      const delay =
        saved.status === 'running'
          ? Math.max(2_500, rateLimitSec * 1000 + 300)
          : nextPollDelayMs(saved, Date.now(), rateLimitSec);
      await keepAliveSleep(delay, planId);
    }
  } catch (err) {
    await updatePlan(planId, (p) => ({
      ...p,
      runnerHeartbeatAt: undefined,
      log: [...p.log, { at: Date.now(), text: `Lỗi bộ chạy nền: ${String((err as Error)?.message || err)}`, level: 'error' as const }].slice(-80),
    })).catch(() => null);
  } finally {
    runningLoops.delete(planId);
    await cleanupCredentials().catch(() => {});
    await scheduleAlarmsForPlans().catch(() => {});
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name.startsWith(ALARM_PREFLIGHT_PREFIX)) {
    void runPreflight(alarm.name.slice(ALARM_PREFLIGHT_PREFIX.length));
    return;
  }
  if (alarm.name.startsWith(ALARM_WAKE_PREFIX) || alarm.name === ALARM_HEARTBEAT) {
    void driveDuePlans();
  }
});

chrome.runtime.onStartup.addListener(() => {
  void scheduleAlarmsForPlans().then(driveDuePlans);
});

chrome.runtime.onInstalled.addListener(() => {
  void scheduleAlarmsForPlans().then(driveDuePlans);
});
