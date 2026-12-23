var rt = Object.defineProperty;
var it = (t, n, e) => n in t ? rt(t, n, { enumerable: !0, configurable: !0, writable: !0, value: e }) : t[n] = e;
var T = (t, n, e) => it(t, typeof n != "symbol" ? n + "" : n, e);
const st = [
  58,
  43,
  197,
  133,
  4,
  165,
  110,
  3,
  44,
  202,
  186,
  28,
  118,
  177,
  32,
  94,
  219,
  6,
  199,
  27,
  101,
  191,
  66,
  115,
  234,
  120,
  10,
  236,
  104,
  108,
  74,
  247,
  68,
  198,
  62,
  203,
  17,
  102,
  185,
  42
];
function ct() {
  return st.slice(-36).slice(0, 32);
}
function ut(t) {
  const n = ct(), e = t % 3 + 1;
  return Array.from({ length: 10 }, (a, r) => n[(t + r * e) % n.length]);
}
function ht(t, n) {
  const e = ut(n).reverse(), a = Array.from(t, (u) => u.charCodeAt(0)), r = [];
  for (; r.length < a.length; )
    r.push(...e);
  return a.map((u, f) => u ^ r[f]);
}
function lt(t) {
  let n = (t || "").toLowerCase();
  n.startsWith("api/") && (n = "/" + n);
  const e = n.indexOf("/api/");
  return e < 0 ? "" : n.slice(e + 5).toUpperCase();
}
function ft(t) {
  const n = new TextEncoder().encode(t);
  let e = "";
  for (let a = 0; a < n.length; a++)
    e += String.fromCharCode(n[a]);
  return btoa(e);
}
function Y(t, n) {
  let e = lt(t);
  if (!e) return null;
  e.length > 22 && (e = e.slice(0, 22));
  const a = ((l) => Math.ceil(Math.random() * l)), r = Date.now() - 0, u = `${a(89) + 10}${r}${a(89) + 10}${e}`, f = a(31), s = [f + 32, ...ht(u, f)].map((l) => String.fromCharCode(l)).join("");
  return ft(s);
}
const z = "https://daotaodaihoc.humg.edu.vn";
class A extends Error {
  constructor(e, a = 0, r = !1) {
    super(e);
    T(this, "status");
    T(this, "requiresOtp");
    this.status = a, this.requiresOtp = r;
  }
}
function mt(t, n) {
  if (!t || t.code !== 200 || !t.data)
    return {
      success: !1,
      message: (t == null ? void 0 : t.message) || "Yêu cầu đăng ký không thành công."
    };
  const e = t.data;
  return e.is_choose ? e.is_thanh_cong ? {
    success: !0,
    needsChoiceConfirm: !0,
    prerequisiteWarning: e.thong_bao_tien_quyet || void 0,
    message: `Cổng đã lưu kèm cảnh báo: ${t.message || e.thong_bao_loi || "cần xác nhận thêm"}`
  } : {
    success: !1,
    needsChoiceConfirm: !0,
    message: t.message || e.thong_bao_loi || "Hệ thống trường yêu cầu xác nhận thêm."
  } : e.is_thanh_cong ? {
    success: !0,
    prerequisiteWarning: e.thong_bao_tien_quyet || void 0,
    message: e.thong_bao_loi || (n ? "Đăng ký thành công" : "Đã hủy học phần")
  } : {
    success: !1,
    message: e.thong_bao_loi || t.message || "Không thể xử lý đăng ký học phần."
  };
}
function C(t) {
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}
function j(t) {
  const n = C(t == null ? void 0 : t.currentUserRaw);
  return n != null && n.userName ? String(n.userName) : null;
}
function dt(t) {
  const n = t.fetchImpl ?? ((...s) => fetch(...s));
  async function e(s) {
    var g;
    const l = C(s.currentUserRaw);
    if (!(l != null && l.refresh_token)) return null;
    const c = `${z}/api/auth/login`, o = {
      "Content-Type": "application/x-www-form-urlencoded",
      idpc: s.idpc ?? l.idpc ?? "0"
    }, i = Y(c);
    i && (o.ua = i);
    const h = await n(c, {
      method: "POST",
      headers: o,
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: l.refresh_token }).toString()
    });
    if (!h.ok) return null;
    const d = await h.json().catch(() => null);
    if (!(d != null && d.access_token)) return null;
    const m = {
      ...s,
      currentUserRaw: JSON.stringify({ ...l, ...d }),
      savedAt: Date.now()
    };
    return await ((g = t.onCredentialsRefreshed) == null ? void 0 : g.call(t, m)), m;
  }
  async function a(s, l, c = !1) {
    const o = await t.getCredentials(), i = C(o == null ? void 0 : o.currentUserRaw);
    if (!o || !(i != null && i.access_token))
      throw new A("Không có phiên đăng nhập HUMG đã lưu cho kế hoạch hẹn giờ.", 401);
    const h = `${z}/api/${s}`, d = {
      Authorization: `Bearer ${i.access_token}`,
      idpc: o.idpc ?? i.idpc ?? "0",
      "Content-Type": typeof l == "string" ? "text/plain;charset=UTF-8" : "application/json"
    }, m = Y(h);
    m && (d.ua = m);
    const g = await n(h, {
      method: "POST",
      headers: d,
      body: typeof l == "string" ? l : JSON.stringify(l)
    });
    if (g.status === 412)
      throw new A("Cổng đào tạo yêu cầu xác thực OTP.", 412, !0);
    const y = await g.json().catch(() => null), v = String((y == null ? void 0 : y.message) || g.statusText || "").trim().toLowerCase();
    if (!c && (g.status === 401 || v === "expired" || v === "loggedoff")) {
      if (await e(o)) return a(s, l, !0);
      throw new A(
        "Phiên đăng nhập HUMG đã hết hạn / bị đăng xuất. Hãy đăng nhập lại trên daotaodaihoc.humg.edu.vn.",
        401
      );
    }
    if (!g.ok)
      throw new A((y == null ? void 0 : y.message) || `Lỗi máy chủ (${g.status})`, g.status);
    return y;
  }
  async function r() {
    var v;
    const s = await t.getCredentials();
    let l = 0;
    const c = C(s == null ? void 0 : s.settingDangNhapRaw), o = Array.isArray(c) ? c[0] : c;
    o != null && o.gioi_han_dkmh_bat && (l = Number(o.gioi_han_dkmh_khoang_cach_giay) || 0);
    const [i, h] = await Promise.all([
      a("dkmh/w-locdsnhomto", {
        is_CVHT: !1,
        additional: { paging: { limit: 99999, page: 1 }, ordering: [{ name: "", order_type: "" }] }
      }).catch((_) => ({ __error: _ })),
      a("dkmh/w-locdskqdkmhsinhvien", { is_CVHT: !1, is_Clear: !1 }).catch(() => null)
    ]);
    if (i != null && i.__error) {
      const _ = i.__error;
      if (_ instanceof A && (_.status === 401 || _.requiresOtp)) throw _;
    }
    const d = (i == null ? void 0 : i.data) || {}, m = Array.isArray(d.ds_nhom_to) ? d.ds_nhom_to : [], g = {};
    for (const _ of d.ds_mon_hoc || []) g[_.ma] = _.ten;
    const y = (((v = h == null ? void 0 : h.data) == null ? void 0 : v.ds_kqdkmh) || []).filter(
      (_) => {
        var B;
        return (_ == null ? void 0 : _.ngay_dang_ky) && ((B = _ == null ? void 0 : _.to_hoc) == null ? void 0 : B.id_to_hoc);
      }
    );
    return {
      open: !!d.trong_thoi_gian_dang_ky && m.length > 0,
      hocKy: d.hoc_ky_dang_ky,
      sections: m,
      subjectNames: g,
      registered: y,
      message: (i == null ? void 0 : i.__error) instanceof Error ? i.__error.message : (i == null ? void 0 : i.message) || d.dien_giai_enable_chung || void 0,
      rateLimitMinIntervalSec: l
    };
  }
  async function u(s, l) {
    const c = await t.getCredentials(), o = Number((c == null ? void 0 : c.nganh) || 1) || 1;
    try {
      const i = await a("dkmh/w-xulydkmhsinhvien", {
        filter: { id_to_hoc: s, is_checked: l, sv_nganh: o }
      });
      return mt(i, l);
    } catch (i) {
      return i instanceof A ? {
        success: !1,
        requiresOtp: i.requiresOtp,
        transient: i.status === 0 || i.status >= 500 || i.status === 429,
        message: i.message
      } : {
        success: !1,
        transient: !0,
        message: i instanceof Error ? i.message : "Lỗi kết nối mạng"
      };
    }
  }
  async function f() {
    try {
      const s = await a("dkmh/w-locdskqdkmhsinhvien", { is_CVHT: !1, is_Clear: !1 });
      return (s == null ? void 0 : s.code) === 200 ? { ok: !0, message: "Phiên đăng nhập hợp lệ." } : { ok: !1, message: (s == null ? void 0 : s.message) || "Không xác minh được phiên đăng nhập." };
    } catch (s) {
      return { ok: !1, message: s instanceof Error ? s.message : "Lỗi kết nối" };
    }
  }
  return { post: a, loadRegistrationState: r, submit: u, checkSession: f };
}
const _t = ["armed", "waiting_open", "running"], K = 9e4, V = 10 * 6e4, gt = 25e3;
function p(t) {
  return _t.includes(t.status);
}
const J = { drop: 0, swap: 1, add: 2 };
function wt(t) {
  return [...t].sort((n, e) => J[n.action] - J[e.action]);
}
function E(t) {
  return String(t ?? "").trim().replace(/^0+(?=\d)/, "").toLowerCase();
}
function pt(t, n, e) {
  if (!t) return null;
  if (t.id_to_hoc) {
    const r = e.find((u) => u.id_to_hoc === t.id_to_hoc);
    if (r) return r;
  }
  const a = e.filter(
    (r) => r.ma_mon === n && E(r.nhom_to) === E(t.nhom_to)
  );
  if (a.length === 0) return null;
  if (t.to) {
    const r = a.find((u) => E(u.to) === E(t.to));
    if (r) return r;
  }
  return a[0];
}
function yt(t, n) {
  var e;
  if ((e = t.previous) != null && e.id_to_hoc) {
    const a = n.find((r) => r.to_hoc.id_to_hoc === t.previous.id_to_hoc);
    if (a) return a;
  }
  return n.find((a) => a.to_hoc.ma_mon === t.ma_mon);
}
function w(t, n, e, a) {
  t.log = [...t.log, { at: a, text: n, level: e }].slice(-80), t.lastMessage = n;
}
function kt(t) {
  if (!t.items.every((a) => a.status !== "pending")) return t.status;
  const e = t.items.filter((a) => a.status === "success" || a.status === "skipped").length;
  return e === t.items.length ? "completed" : e === 0 ? "failed" : "partial";
}
async function St(t, n) {
  var l;
  const e = { ...t, items: t.items.map((c) => ({ ...c })), log: [...t.log] }, a = n.now();
  e.lastCheckAt = a;
  let r;
  try {
    r = await n.loadState();
  } catch (c) {
    const o = c instanceof Error ? c.message : "Không tải được trạng thái cổng đăng ký";
    return w(e, `Lỗi khi kiểm tra cổng: ${o}`, "error", a), e.status === "armed" && (e.status = "waiting_open"), e;
  }
  if (!r.open)
    return e.status !== "waiting_open" ? w(
      e,
      `Cổng chưa mở${r.message ? ` (${r.message})` : ""} — tiếp tục chờ...`,
      "info",
      a
    ) : e.lastMessage = `Cổng chưa mở${r.message ? ` (${r.message})` : ""} — đang chờ...`, e.status = "waiting_open", e;
  e.status !== "running" && (e.status = "running", e.startedAt = e.startedAt ?? a, w(e, `Cổng đã mở (${r.sections.length} nhóm học phần). Bắt đầu thực hiện kế hoạch.`, "success", a));
  let u = [...r.registered];
  const f = Math.max(350, (r.rateLimitMinIntervalSec || 0) * 1e3 + 150);
  let s = !0;
  for (const c of wt(e.items)) {
    if (c.status !== "pending") continue;
    const o = e.items.find((m) => m.key === c.key), i = n.now();
    if (o.action === "drop") {
      const m = yt(o, u);
      if (m != null && m.to_hoc.ten_mon && o.ten_mon === o.ma_mon && (o.ten_mon = m.to_hoc.ten_mon), !m) {
        o.status = "skipped", o.message = "Môn này không còn trong kết quả đăng ký — bỏ qua.", o.doneAt = i, w(e, `${o.ten_mon}: ${o.message}`, "info", i);
        continue;
      }
      if (!m.enable_xoa) {
        o.status = "failed", o.message = m.dien_giai_enable_xoa || "Cổng không cho phép hủy môn này.", o.doneAt = i, w(e, `${o.ten_mon}: ${o.message}`, "error", i);
        continue;
      }
      s || await n.sleep(f), s = !1, o.attempts++;
      const g = await n.submit(m.to_hoc.id_to_hoc, !1);
      X(e, o, g, n.now()), g.success && (u = u.filter((y) => y.to_hoc.id_to_hoc !== m.to_hoc.id_to_hoc));
      continue;
    }
    const h = pt(o.target, o.ma_mon, r.sections);
    if (!h) {
      o.attempts++, o.message = `Không tìm thấy nhóm ${((l = o.target) == null ? void 0 : l.nhom_to) ?? "?"} của môn ${o.ma_mon} trong danh sách mở.`, o.attempts >= e.maxAttemptsPerItem && (o.status = "failed", o.doneAt = i, w(e, `${o.ten_mon}: ${o.message}`, "error", i));
      continue;
    }
    if (h.ten_mon && (!o.ten_mon || o.ten_mon === o.ma_mon) && (o.ten_mon = h.ten_mon), r.subjectNames[o.ma_mon] && o.ten_mon === o.ma_mon && (o.ten_mon = r.subjectNames[o.ma_mon]), u.some((m) => m.to_hoc.id_to_hoc === h.id_to_hoc) || h.is_dk) {
      o.status = "skipped", o.message = `Đã có sẵn nhóm ${h.nhom_to} trong kết quả đăng ký.`, o.doneAt = i, w(e, `${o.ten_mon}: ${o.message}`, "info", i);
      continue;
    }
    if (Number(h.sl_cl) <= 0) {
      o.attempts++, o.message = `Nhóm ${h.nhom_to} đang hết chỗ (${h.sl_dk}/${h.sl_cp}) — sẽ thử lại.`, o.attempts >= e.maxAttemptsPerItem && (o.status = "failed", o.message = `Nhóm ${h.nhom_to} hết chỗ sau ${o.attempts} lần thử.`, o.doneAt = i, w(e, `${o.ten_mon}: ${o.message}`, "error", i));
      continue;
    }
    s || await n.sleep(f), s = !1, o.attempts++;
    const d = await n.submit(h.id_to_hoc, !0);
    X(e, o, d, n.now()), d.success && (u = u.filter((m) => m.to_hoc.ma_mon !== o.ma_mon), u.push({
      id_kqdk: "local",
      ngay_dang_ky: (/* @__PURE__ */ new Date()).toISOString(),
      enable_xoa: !0,
      to_hoc: h
    }));
  }
  if (e.status = kt(e), !p(e)) {
    e.completedAt = n.now();
    const c = e.items.filter((h) => h.status === "success").length, o = e.items.filter((h) => h.status === "skipped").length, i = e.items.filter((h) => h.status === "failed").length;
    w(
      e,
      `Hoàn tất: ${c} thành công, ${o} bỏ qua, ${i} thất bại.`,
      i > 0 ? "error" : "success",
      e.completedAt
    );
  }
  return e;
}
function X(t, n, e, a) {
  const r = n.action === "drop" ? "Hủy" : n.action === "swap" ? "Đổi nhóm" : "Đăng ký";
  if (e.success) {
    n.status = "success", n.doneAt = a, n.message = e.prerequisiteWarning ? `${e.message} · ${e.prerequisiteWarning}` : e.message, w(t, `${r} ${n.ten_mon} (${n.ma_mon}${n.target ? ` - N${n.target.nhom_to}` : ""}): ${n.message}`, "success", a);
    return;
  }
  n.message = e.message;
  const u = e.transient ? t.maxAttemptsPerItem : Math.min(t.maxAttemptsPerItem, 3);
  e.requiresOtp || n.attempts >= u ? (n.status = "failed", n.doneAt = a, w(t, `${r} ${n.ten_mon} thất bại: ${e.message}`, "error", a)) : w(t, `${r} ${n.ten_mon} chưa được (${e.message}) — sẽ thử lại.`, "info", a);
}
function At(t, n) {
  return n > t.openAt + t.waitWindowMin * 6e4;
}
function vt(t, n) {
  const e = { ...t, items: t.items.map((r) => ({ ...r })), log: [...t.log] };
  for (const r of e.items)
    r.status === "pending" && (r.status = "failed", r.doneAt = n, r.message = r.message || "Hết thời gian chờ cổng mở.");
  const a = e.items.some((r) => r.status === "success");
  return e.status = e.status === "waiting_open" || e.status === "armed" ? "expired" : a ? "partial" : "failed", e.completedAt = n, w(e, `Hết thời gian chờ (${e.waitWindowMin} phút sau giờ hẹn).`, "error", n), e;
}
function bt(t, n, e = 0) {
  const a = n - t.openAt, r = a < 3 * 6e4 ? 2e3 : a < 15 * 6e4 ? 5e3 : 1e4, u = Math.floor(Math.random() * 600);
  return Math.max(r, e * 1e3 + 200) + u;
}
const N = "humg_dkhp_sched_plans_v1", x = "humg_dkhp_sched_cred_v1_";
function b() {
  var t;
  return typeof chrome < "u" && !!((t = chrome.storage) != null && t.local);
}
async function S() {
  return b() ? (await chrome.storage.local.get([N]))[N] || [] : [];
}
async function Mt(t) {
  b() && await chrome.storage.local.set({ [N]: t });
}
let Q = Promise.resolve();
function G(t) {
  const n = Q.then(async () => {
    const e = await S(), { plans: a, result: r } = t(e);
    return await Mt(a), r;
  });
  return Q = n.catch(() => {
  }), n;
}
function k(t, n) {
  return G((e) => {
    const a = e.findIndex((f) => f.id === t);
    if (a < 0) return { plans: e, result: null };
    const r = n(e[a]), u = [...e];
    return u[a] = r, { plans: u, result: r };
  });
}
async function tt(t) {
  if (!b()) return null;
  const n = x + t;
  return (await chrome.storage.local.get([n]))[n] || null;
}
async function I(t, n) {
  b() && await chrome.storage.local.set({ [x + t]: n });
}
async function Ut(t) {
  b() && await chrome.storage.local.remove(x + t);
}
const L = "humg_bridge_session_v1", R = "https://daotaodaihoc.humg.edu.vn/*";
async function O(t) {
  var n;
  try {
    (n = chrome.storage) != null && n.session && await chrome.storage.session.set({ [L]: t });
  } catch {
  }
}
async function Et() {
  var t;
  try {
    return (t = chrome.storage) != null && t.session && (await chrome.storage.session.get([L]))[L] || null;
  } catch {
    return null;
  }
}
async function et() {
  var t;
  try {
    const n = await chrome.tabs.query({ url: R });
    for (const e of n)
      if (e.id !== void 0)
        try {
          const a = await chrome.tabs.sendMessage(e.id, {
            type: "HUMG_GET_SESSION"
          });
          if ((t = a == null ? void 0 : a.snapshot) != null && t.currentUserRaw)
            return await O(a.snapshot), a.snapshot;
        } catch {
        }
  } catch {
  }
  return Et();
}
async function q() {
  await et();
  const t = chrome.runtime.getURL("workspace.html"), n = await chrome.tabs.query({ url: t });
  if (n.length > 0 && n[0].id !== void 0) {
    await chrome.tabs.update(n[0].id, { active: !0 }), n[0].windowId !== void 0 && await chrome.windows.update(n[0].windowId, { focused: !0 }).catch(() => {
    });
    return;
  }
  await chrome.tabs.create({ url: t, active: !0 });
}
async function Ct() {
  const t = await chrome.tabs.query({ url: R });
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
  q().catch(() => {
  });
});
chrome.runtime.onMessage.addListener((t, n, e) => {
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
  return (t == null ? void 0 : t.type) === "HUMG_SYNC_SESSION" && t.snapshot ? (O(t.snapshot).then(() => $t(t.snapshot)).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_ARM" && t.plan && t.credentials ? (Ht(t.plan, t.credentials).then(() => e({ ok: !0 })).catch((a) => e({ ok: !1, error: String((a == null ? void 0 : a.message) || a) })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_CANCEL" && t.id ? (at(String(t.id)).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_REMOVE" && t.id ? (Pt(String(t.id)).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_RUN_NOW" && t.id ? (k(String(t.id), (a) => ({ ...a, openAt: Math.min(a.openAt, Date.now()) })).then(() => U()).catch(() => {
  }), e({ ok: !0 }), !0) : (t == null ? void 0 : t.type) === "HUMG_REQUEST_SESSION" ? (et().then((a) => e({ snapshot: a })).catch(() => e({ snapshot: null })), !0) : (t == null ? void 0 : t.type) === "HUMG_UPDATE_TOKEN_IN_PORTAL" && t.currentUserRaw ? (chrome.tabs.query({ url: R }).then((a) => {
    for (const r of a)
      r.id !== void 0 && chrome.tabs.sendMessage(r.id, {
        type: "HUMG_SET_CURRENT_USER",
        currentUserRaw: t.currentUserRaw
      }).catch(() => {
      });
    e({ ok: !0 });
  }).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_OPEN_WORKSPACE" ? ((t.snapshot ? O(t.snapshot) : Promise.resolve()).then(() => q()).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_FOCUS_PORTAL" ? (Ct().then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : !1;
});
chrome.notifications.onClicked.addListener(() => {
  q().catch(() => {
  });
});
const F = "humg-sched-wake-", $ = "humg-sched-pre-", D = "humg-sched-heartbeat", H = /* @__PURE__ */ new Set();
function P(t, n) {
  try {
    chrome.notifications.create(
      {
        type: "basic",
        iconUrl: chrome.runtime.getURL("icons/icon128.png"),
        title: t,
        message: n,
        priority: 2,
        requireInteraction: !0
      },
      () => void chrome.runtime.lastError
    );
  } catch {
  }
}
const nt = (t) => new Promise((n) => setTimeout(n, t));
async function Z(t, n) {
  const e = Date.now() + t;
  for (; Date.now() < e; )
    await nt(Math.min(1e4, Math.max(0, e - Date.now()))), await k(n, (a) => ({ ...a, runnerHeartbeatAt: Date.now() })).catch(() => null);
}
async function M() {
  const n = (await S()).filter(p), e = Date.now();
  for (const a of n) {
    const r = Math.max(e + 1e3, a.openAt - K);
    await chrome.alarms.create(F + a.id, { when: r }), a.openAt - V > e && await chrome.alarms.create($ + a.id, { when: a.openAt - V });
  }
  n.length > 0 ? await chrome.alarms.create(D, { periodInMinutes: 1 }) : await chrome.alarms.clear(D);
}
async function W() {
  const t = await S(), n = new Set(t.map((e) => e.scopeKey));
  for (const e of n)
    t.some((a) => a.scopeKey === e && p(a)) || await Ut(e);
}
async function Ht(t, n) {
  if (!t.authorizedAt) throw new Error("Kế hoạch chưa được xác nhận ủy quyền.");
  const e = j(n);
  if (!e || e !== t.scopeKey)
    throw new Error("Phiên đăng nhập không khớp với mã sinh viên của kế hoạch.");
  await I(t.scopeKey, { ...n, savedAt: Date.now() });
  const a = Date.now();
  await G((r) => {
    const u = r.map(
      (f) => f.scopeKey === t.scopeKey && p(f) && f.id !== t.id ? {
        ...f,
        status: "cancelled",
        completedAt: a,
        log: [...f.log, { at: a, text: "Đã thay bằng kế hoạch mới.", level: "info" }]
      } : f
    );
    return { plans: [t, ...u.filter((f) => f.id !== t.id)].slice(0, 20), result: null };
  }), await M(), t.openAt - K <= Date.now() && U();
}
async function at(t) {
  await k(
    t,
    (n) => p(n) ? {
      ...n,
      status: "cancelled",
      completedAt: Date.now(),
      log: [...n.log, { at: Date.now(), text: "Đã hủy kế hoạch theo yêu cầu.", level: "info" }]
    } : n
  ), await chrome.alarms.clear(F + t), await chrome.alarms.clear($ + t), await W(), await M();
}
async function Pt(t) {
  const n = (await S()).find((e) => e.id === t);
  n && p(n) && await at(t), await G((e) => ({ plans: e.filter((a) => a.id !== t), result: null })), await W();
}
async function $t(t) {
  if (!(t != null && t.currentUserRaw)) return;
  const n = j(t);
  if (!n || !(await S()).some((r) => r.scopeKey === n && p(r))) return;
  const a = await tt(n);
  (a == null ? void 0 : a.currentUserRaw) !== t.currentUserRaw && await I(n, {
    currentUserRaw: t.currentUserRaw,
    currentUserInfoRaw: t.currentUserInfoRaw ?? (a == null ? void 0 : a.currentUserInfoRaw) ?? null,
    idpc: t.idpc ?? (a == null ? void 0 : a.idpc) ?? null,
    nganh: t.nganh ?? (a == null ? void 0 : a.nganh) ?? null,
    settingDangNhapRaw: t.settingDangNhapRaw ?? (a == null ? void 0 : a.settingDangNhapRaw) ?? null,
    savedAt: Date.now()
  });
}
function ot(t) {
  return dt({
    getCredentials: () => tt(t),
    onCredentialsRefreshed: async (n) => {
      await I(t, n);
      const e = await chrome.tabs.query({ url: R }).catch(() => []);
      for (const a of e)
        a.id !== void 0 && chrome.tabs.sendMessage(a.id, { type: "HUMG_SET_CURRENT_USER", currentUserRaw: n.currentUserRaw }).catch(() => {
        });
    }
  });
}
async function Rt(t) {
  const n = (await S()).find((a) => a.id === t);
  if (!n || !p(n)) return;
  const e = await ot(n.scopeKey).checkSession();
  await k(t, (a) => ({
    ...a,
    log: [
      ...a.log,
      {
        at: Date.now(),
        text: e.ok ? "Kiểm tra trước giờ mở: phiên đăng nhập hợp lệ." : `Kiểm tra trước giờ mở THẤT BẠI: ${e.message}`,
        level: e.ok ? "success" : "error"
      }
    ].slice(-80)
  })), e.ok || P(
    "HUMG ĐKHP: Cần đăng nhập lại trước giờ mở cổng!",
    `${e.message} Hãy mở daotaodaihoc.humg.edu.vn và đăng nhập — extension sẽ tự cập nhật phiên cho kế hoạch.`
  );
}
async function U() {
  const t = await S(), n = Date.now();
  for (const e of t)
    p(e) && (e.openAt - K > n || H.has(e.id) || e.runnerHeartbeatAt && n - e.runnerHeartbeatAt < gt || Tt(e.id));
}
async function Tt(t) {
  if (!H.has(t)) {
    H.add(t);
    try {
      let n = await k(t, (f) => ({ ...f, runnerHeartbeatAt: Date.now() }));
      if (!n || !p(n)) return;
      if (!n.authorizedAt) {
        await k(t, (f) => ({ ...f, status: "failed", lastMessage: "Thiếu xác nhận ủy quyền." }));
        return;
      }
      const e = n.openAt - Date.now();
      e > 0 && await Z(e, t);
      const a = ot(n.scopeKey);
      let r = 0, u = !1;
      for (; ; ) {
        if (n = (await S()).find((c) => c.id === t) || null, !n || !p(n)) return;
        if (At(n, Date.now())) {
          const c = vt(n, Date.now());
          await k(t, (o) => p(o) ? { ...c, runnerHeartbeatAt: void 0 } : o), P("HUMG ĐKHP: Kế hoạch hẹn giờ đã hết thời gian chờ", c.lastMessage || "");
          return;
        }
        const f = await St(n, {
          loadState: async () => {
            const c = await a.loadRegistrationState();
            return r = c.rateLimitMinIntervalSec, c;
          },
          submit: (c, o) => a.submit(c, o),
          sleep: nt,
          now: () => Date.now()
        }), s = await k(
          t,
          (c) => c.status === "cancelled" ? c : { ...f, runnerHeartbeatAt: Date.now() }
        );
        if (!s || !p(s)) {
          if (s && s.status !== "cancelled") {
            const c = s.items.filter((i) => i.status === "success").length, o = s.items.filter((i) => i.status === "failed").length;
            P(
              o === 0 ? "HUMG ĐKHP: Đã tự đăng ký theo kế hoạch!" : "HUMG ĐKHP: Kế hoạch hoàn tất có lỗi",
              `${c} thành công · ${o} thất bại. Mở tab ĐKHP Thông Minh để xem chi tiết.`
            );
          }
          return;
        }
        s.status === "running" && !u && (u = !0, P("HUMG ĐKHP: Cổng đã mở — đang tự đăng ký", s.label));
        const l = s.status === "running" ? Math.max(2500, r * 1e3 + 300) : bt(s, Date.now(), r);
        await Z(l, t);
      }
    } catch (n) {
      await k(t, (e) => ({
        ...e,
        runnerHeartbeatAt: void 0,
        log: [...e.log, { at: Date.now(), text: `Lỗi bộ chạy nền: ${String((n == null ? void 0 : n.message) || n)}`, level: "error" }].slice(-80)
      })).catch(() => null);
    } finally {
      H.delete(t), await W().catch(() => {
      }), await M().catch(() => {
      });
    }
  }
}
chrome.alarms.onAlarm.addListener((t) => {
  if (t.name.startsWith($)) {
    Rt(t.name.slice($.length));
    return;
  }
  (t.name.startsWith(F) || t.name === D) && U();
});
chrome.runtime.onStartup.addListener(() => {
  M().then(U);
});
chrome.runtime.onInstalled.addListener(() => {
  M().then(U);
});
