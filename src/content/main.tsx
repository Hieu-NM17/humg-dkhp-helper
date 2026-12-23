/**
 * Lightweight content script for https://daotaodaihoc.humg.edu.vn/*
 * - Zero React runtime overhead (~3 KB bundled)
 * - Safely bridges sessionStorage to the dedicated Extension tab
 * - Gracefully self-disables if the extension is reloaded (prevents "Extension context invalidated")
 */

const HOST_ID = 'humg-dkhp-helper-launcher-root';

function isExtensionContextAlive(): boolean {
  try {
    return typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

function safeSendMessage(payload: Record<string, unknown>): boolean {
  if (!isExtensionContextAlive()) return false;
  try {
    const result = chrome.runtime.sendMessage(payload);
    if (result && typeof (result as Promise<unknown>).catch === 'function') {
      (result as Promise<unknown>).catch(() => {
        // Ignore transient service worker / context errors
      });
    }
    return true;
  } catch {
    return false;
  }
}

function readPortalSessionSnapshot() {
  return {
    currentUserRaw: sessionStorage.getItem('CURRENT_USER'),
    currentUserInfoRaw: sessionStorage.getItem('CURRENT_USER_INFO'),
    idpc: sessionStorage.getItem('idpc'),
    settingDangNhapRaw: sessionStorage.getItem('SettingDangNhap'),
    nganh: sessionStorage.getItem('nganh'),
    capturedAt: Date.now(),
  };
}

let syncIntervalId: number | null = null;

function stopBackgroundSync(): void {
  if (syncIntervalId !== null) {
    window.clearInterval(syncIntervalId);
    syncIntervalId = null;
  }
}

function syncSessionToBackground(): void {
  if (!isExtensionContextAlive()) {
    stopBackgroundSync();
    return;
  }
  const snapshot = readPortalSessionSnapshot();
  if (snapshot.currentUserRaw) {
    const ok = safeSendMessage({ type: 'HUMG_SYNC_SESSION', snapshot });
    if (!ok) stopBackgroundSync();
  }
}

if (isExtensionContextAlive() && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    try {
      if (msg?.type === 'HUMG_GET_SESSION') {
        sendResponse({ snapshot: readPortalSessionSnapshot() });
        return true;
      }
      if (msg?.type === 'HUMG_SET_CURRENT_USER' && typeof msg.currentUserRaw === 'string') {
        sessionStorage.setItem('CURRENT_USER', msg.currentUserRaw);
        sendResponse({ ok: true });
        return true;
      }
    } catch {
      // Ignore storage/context errors
    }
    return false;
  });
}

function mountLauncher(): void {
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.all = 'initial';
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = `
    .humg-launcher-btn {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 2147483630;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 10px 16px;
      border-radius: 0.5rem;
      border: 1px solid rgba(255, 255, 255, 0.28);
      background: linear-gradient(180deg, #0d6efd 0%, #0b5ed7 100%);
      color: #ffffff;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
      box-shadow: 0 10px 24px rgba(13, 110, 253, 0.35);
      cursor: pointer;
      transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
    }
    .humg-launcher-btn:hover {
      background: linear-gradient(180deg, #0b5ed7 0%, #0a58ca 100%);
      transform: translateY(-1px);
      box-shadow: 0 12px 28px rgba(13, 110, 253, 0.45);
    }
    .humg-launcher-btn:active {
      transform: scale(0.98);
    }
    .humg-launcher-text {
      display: flex;
      flex-direction: column;
      text-align: left;
      line-height: 1.2;
    }
    .humg-launcher-title {
      font-size: 12.5px;
      font-weight: 700;
    }
    .humg-launcher-sub {
      font-size: 10.5px;
      color: rgba(255, 255, 255, 0.85);
      margin-top: 2px;
    }
  `;
  shadow.appendChild(styleEl);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'humg-launcher-btn';
  btn.title = 'Mở tab riêng HUMG ĐKHP Thông Minh (không đè lên trang đào tạo)';
  btn.innerHTML = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
      <line x1="16" y1="2" x2="16" y2="6"></line>
      <line x1="8" y1="2" x2="8" y2="6"></line>
      <line x1="3" y1="10" x2="21" y2="10"></line>
    </svg>
    <span class="humg-launcher-text">
      <span class="humg-launcher-title">Mở tab ĐKHP Thông Minh</span>
      <span class="humg-launcher-sub">Tab riêng · Live TKB · Canh slot</span>
    </span>
  `;

  btn.addEventListener('click', () => {
    if (!isExtensionContextAlive()) {
      const sub = btn.querySelector('.humg-launcher-sub');
      if (sub) sub.textContent = 'Extension vừa cập nhật — bấm F5 trang này!';
      return;
    }
    const snapshot = readPortalSessionSnapshot();
    safeSendMessage({ type: 'HUMG_OPEN_WORKSPACE', snapshot });
  });

  shadow.appendChild(btn);

  syncSessionToBackground();
  syncIntervalId = window.setInterval(syncSessionToBackground, 5000);
  window.addEventListener('hashchange', syncSessionToBackground);
}

mountLauncher();
