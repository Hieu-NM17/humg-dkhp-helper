/// <reference types="chrome" />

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
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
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
