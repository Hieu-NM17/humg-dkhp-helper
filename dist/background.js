const o = "humg_bridge_session_v1", i = "https://daotaodaihoc.humg.edu.vn/*";
async function c(t) {
  var r;
  try {
    (r = chrome.storage) != null && r.session && await chrome.storage.session.set({ [o]: t });
  } catch {
  }
}
async function s() {
  var t;
  try {
    return (t = chrome.storage) != null && t.session && (await chrome.storage.session.get([o]))[o] || null;
  } catch {
    return null;
  }
}
async function h() {
  var t;
  try {
    const r = await chrome.tabs.query({ url: i });
    for (const e of r)
      if (e.id !== void 0)
        try {
          const a = await chrome.tabs.sendMessage(e.id, {
            type: "HUMG_GET_SESSION"
          });
          if ((t = a == null ? void 0 : a.snapshot) != null && t.currentUserRaw)
            return await c(a.snapshot), a.snapshot;
        } catch {
        }
  } catch {
  }
  return s();
}
async function n() {
  await h();
  const t = chrome.runtime.getURL("workspace.html"), r = await chrome.tabs.query({ url: t });
  if (r.length > 0 && r[0].id !== void 0) {
    await chrome.tabs.update(r[0].id, { active: !0 }), r[0].windowId !== void 0 && await chrome.windows.update(r[0].windowId, { focused: !0 }).catch(() => {
    });
    return;
  }
  await chrome.tabs.create({ url: t, active: !0 });
}
async function d() {
  const t = await chrome.tabs.query({ url: i });
  if (t.length > 0 && t[0].id !== void 0) {
    await chrome.tabs.update(t[0].id, { active: !0 }), t[0].windowId !== void 0 && await chrome.windows.update(t[0].windowId, { focused: !0 }).catch(() => {
    });
    return;
  }
  await chrome.tabs.create({
    url: "https://daotaodaihoc.humg.edu.vn/#/dangkymonhoc",
    active: !0
  });
}
chrome.action.onClicked.addListener(() => {
  n().catch(() => {
  });
});
chrome.runtime.onMessage.addListener((t, r, e) => {
  if ((t == null ? void 0 : t.type) === "HUMG_NOTIFY") {
    try {
      chrome.notifications.create(
        {
          type: "basic",
          iconUrl: chrome.runtime.getURL("icons/icon128.png"),
          title: t.title || "HUMG ĐKHP Thông Minh",
          message: t.message || "",
          priority: 2
        },
        () => {
          chrome.runtime.lastError;
        }
      );
    } catch {
    }
    return e({ ok: !0 }), !0;
  }
  return (t == null ? void 0 : t.type) === "HUMG_SYNC_SESSION" && t.snapshot ? (c(t.snapshot).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_REQUEST_SESSION" ? (h().then((a) => e({ snapshot: a })).catch(() => e({ snapshot: null })), !0) : (t == null ? void 0 : t.type) === "HUMG_UPDATE_TOKEN_IN_PORTAL" && t.currentUserRaw ? (chrome.tabs.query({ url: i }).then((a) => {
    for (const u of a)
      u.id !== void 0 && chrome.tabs.sendMessage(u.id, {
        type: "HUMG_SET_CURRENT_USER",
        currentUserRaw: t.currentUserRaw
      }).catch(() => {
      });
    e({ ok: !0 });
  }).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_OPEN_WORKSPACE" ? ((t.snapshot ? c(t.snapshot) : Promise.resolve()).then(() => n()).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_FOCUS_PORTAL" ? (d().then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : !1;
});
chrome.notifications.onClicked.addListener(() => {
  n().catch(() => {
  });
});
