var wt = Object.defineProperty;
var bt = (t, n, e) => n in t ? wt(t, n, { enumerable: !0, configurable: !0, writable: !0, value: e }) : t[n] = e;
var K = (t, n, e) => bt(t, typeof n != "symbol" ? n + "" : n, e);
const yt = [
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
function kt() {
  return yt.slice(-36).slice(0, 32);
}
function Mt(t) {
  const n = kt(), e = t % 3 + 1;
  return Array.from({ length: 10 }, (o, a) => n[(t + a * e) % n.length]);
}
function St(t, n) {
  const e = Mt(n).reverse(), o = Array.from(t, (i) => i.charCodeAt(0)), a = [];
  for (; a.length < o.length; )
    a.push(...e);
  return o.map((i, c) => i ^ a[c]);
}
function vt(t) {
  let n = (t || "").toLowerCase();
  n.startsWith("api/") && (n = "/" + n);
  const e = n.indexOf("/api/");
  return e < 0 ? "" : n.slice(e + 5).toUpperCase();
}
function At(t) {
  const n = new TextEncoder().encode(t);
  let e = "";
  for (let o = 0; o < n.length; o++)
    e += String.fromCharCode(n[o]);
  return btoa(e);
}
function et(t, n) {
  let e = vt(t);
  if (!e) return null;
  e.length > 22 && (e = e.slice(0, 22));
  const o = ((u) => Math.ceil(Math.random() * u)), a = Date.now() - 0, i = `${o(89) + 10}${a}${o(89) + 10}${e}`, c = o(31), s = [c + 32, ...St(i, c)].map((u) => String.fromCharCode(u)).join("");
  return At(s);
}
const nt = "https://daotaodaihoc.humg.edu.vn";
class $ extends Error {
  constructor(e, o = 0, a = !1) {
    super(e);
    K(this, "status");
    K(this, "requiresOtp");
    this.status = o, this.requiresOtp = a;
  }
}
function $t(t, n) {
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
function E(t) {
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}
function ht(t) {
  const n = E(t == null ? void 0 : t.currentUserRaw);
  return n != null && n.userName ? String(n.userName) : null;
}
function Nt(t) {
  const n = t.fetchImpl ?? ((...s) => fetch(...s));
  async function e(s) {
    var _;
    const u = E(s.currentUserRaw);
    if (!(u != null && u.refresh_token)) return null;
    const f = `${nt}/api/auth/login`, r = {
      "Content-Type": "application/x-www-form-urlencoded",
      idpc: s.idpc ?? u.idpc ?? "0"
    }, h = et(f);
    h && (r.ua = h);
    const d = await n(f, {
      method: "POST",
      headers: r,
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: u.refresh_token }).toString()
    });
    if (!d.ok) return null;
    const l = await d.json().catch(() => null);
    if (!(l != null && l.access_token)) return null;
    const p = {
      ...s,
      currentUserRaw: JSON.stringify({ ...u, ...l }),
      savedAt: Date.now()
    };
    return await ((_ = t.onCredentialsRefreshed) == null ? void 0 : _.call(t, p)), p;
  }
  async function o(s, u, f = !1) {
    const r = await t.getCredentials(), h = E(r == null ? void 0 : r.currentUserRaw);
    if (!r || !(h != null && h.access_token))
      throw new $("Không có phiên đăng nhập HUMG đã lưu cho kế hoạch hẹn giờ.", 401);
    const d = `${nt}/api/${s}`, l = {
      Authorization: `Bearer ${h.access_token}`,
      idpc: r.idpc ?? h.idpc ?? "0",
      "Content-Type": typeof u == "string" ? "text/plain;charset=UTF-8" : "application/json"
    }, p = et(d);
    p && (l.ua = p);
    const _ = await n(d, {
      method: "POST",
      headers: l,
      body: typeof u == "string" ? u : JSON.stringify(u)
    });
    if (_.status === 412)
      throw new $("Cổng đào tạo yêu cầu xác thực OTP.", 412, !0);
    const w = await _.json().catch(() => null), M = String((w == null ? void 0 : w.message) || _.statusText || "").trim().toLowerCase();
    if (!f && (_.status === 401 || M === "expired" || M === "loggedoff")) {
      if (await e(r)) return o(s, u, !0);
      throw new $(
        "Phiên đăng nhập HUMG đã hết hạn / bị đăng xuất. Hãy đăng nhập lại trên daotaodaihoc.humg.edu.vn.",
        401
      );
    }
    if (!_.ok)
      throw new $((w == null ? void 0 : w.message) || `Lỗi máy chủ (${_.status})`, _.status);
    return w;
  }
  async function a() {
    var M;
    const s = await t.getCredentials();
    let u = 0;
    const f = E(s == null ? void 0 : s.settingDangNhapRaw), r = Array.isArray(f) ? f[0] : f;
    r != null && r.gioi_han_dkmh_bat && (u = Number(r.gioi_han_dkmh_khoang_cach_giay) || 0);
    const [h, d] = await Promise.all([
      o("dkmh/w-locdsnhomto", {
        is_CVHT: !1,
        additional: { paging: { limit: 99999, page: 1 }, ordering: [{ name: "", order_type: "" }] }
      }).catch((g) => ({ __error: g })),
      o("dkmh/w-locdskqdkmhsinhvien", { is_CVHT: !1, is_Clear: !1 }).catch(() => null)
    ]);
    if (h != null && h.__error) {
      const g = h.__error;
      if (g instanceof $ && (g.status === 401 || g.requiresOtp)) throw g;
    }
    const l = (h == null ? void 0 : h.data) || {}, p = Array.isArray(l.ds_nhom_to) ? l.ds_nhom_to : [], _ = {};
    for (const g of l.ds_mon_hoc || []) _[g.ma] = g.ten;
    const w = (((M = d == null ? void 0 : d.data) == null ? void 0 : M.ds_kqdkmh) || []).filter(
      (g) => {
        var N;
        return (g == null ? void 0 : g.ngay_dang_ky) && ((N = g == null ? void 0 : g.to_hoc) == null ? void 0 : N.id_to_hoc);
      }
    );
    return {
      open: !!l.trong_thoi_gian_dang_ky && p.length > 0,
      hocKy: l.hoc_ky_dang_ky,
      sections: p,
      subjectNames: _,
      registered: w,
      message: (h == null ? void 0 : h.__error) instanceof Error ? h.__error.message : (h == null ? void 0 : h.message) || l.dien_giai_enable_chung || void 0,
      rateLimitMinIntervalSec: u
    };
  }
  async function i(s, u) {
    const f = await t.getCredentials(), r = Number((f == null ? void 0 : f.nganh) || 1) || 1;
    try {
      const h = await o("dkmh/w-xulydkmhsinhvien", {
        filter: { id_to_hoc: s, is_checked: u, sv_nganh: r }
      });
      return $t(h, u);
    } catch (h) {
      return h instanceof $ ? {
        success: !1,
        requiresOtp: h.requiresOtp,
        transient: h.status === 0 || h.status >= 500 || h.status === 429,
        message: h.message
      } : {
        success: !1,
        transient: !0,
        message: h instanceof Error ? h.message : "Lỗi kết nối mạng"
      };
    }
  }
  async function c() {
    try {
      const s = await o("dkmh/w-locdskqdkmhsinhvien", { is_CVHT: !1, is_Clear: !1 });
      return (s == null ? void 0 : s.code) === 200 ? { ok: !0, message: "Phiên đăng nhập hợp lệ." } : { ok: !1, message: (s == null ? void 0 : s.message) || "Không xác minh được phiên đăng nhập." };
    } catch (s) {
      return { ok: !1, message: s instanceof Error ? s.message : "Lỗi kết nối" };
    }
  }
  return { post: o, loadRegistrationState: a, submit: i, checkSession: c };
}
const Tt = {
  2: "Thứ 2",
  3: "Thứ 3",
  4: "Thứ 4",
  5: "Thứ 5",
  6: "Thứ 6",
  7: "Thứ 7",
  8: "Chủ nhật"
};
function z(t) {
  return (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
}
function Ct(t) {
  return t.replace(/&nbsp;/gi, " ").replace(/&rarr;|&#8594;/gi, "->").replace(/&gt;/gi, ">").replace(/&lt;/gi, "<").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'");
}
function Rt(t) {
  if (!t || !t.trim()) return [];
  const n = t.replace(/<hr\s*\/?>/gi, `
`).replace(/<br\s*\/?>/gi, `
`).replace(/<\/(div|p|li|tr)>/gi, `
`).replace(/<[^>]+>/g, " ");
  return Ct(n).split(`
`).map((e) => e.replace(/\s+/g, " ").trim()).filter(Boolean);
}
function Pt(t) {
  const n = z(t), e = n.match(/(?:^|[\s,;(|])(?:thu\s*|t)([2-7])(?=\b|[\s,;)|:])/i);
  if (e)
    return Number(e[1]);
  const o = [
    [/\bthu\s+hai\b|\bmonday\b|\bmon\b/, 2],
    [/\bthu\s+ba\b|\btuesday\b|\btue\b/, 3],
    [/\bthu\s+tu\b|\bwednesday\b|\bwed\b/, 4],
    [/\bthu\s+nam\b|\bthursday\b|\bthu\b(?!\s*[2-8])/, 5],
    [/\bthu\s+sau\b|\bfriday\b|\bfri\b/, 6],
    [/\bthu\s+bay\b|\bsaturday\b|\bsat\b/, 7],
    [/\bchu\s+nhat\b|\bcn\b|\bthu\s*8\b|\bt8\b|\bsunday\b|\bsun\b/, 8]
  ];
  for (const [a, i] of o)
    if (a.test(n)) return i;
  return null;
}
function Ut(t) {
  const n = z(t), e = n.match(
    /(?:tu\s+)?tiet\s*:?\s*(\d{1,2})\s*(?:->|-->|=>|-|–|—|\.\.|den(?:\s+tiet)?|to)\s*(\d{1,2})/i
  );
  if (e) {
    const s = Number(e[1]), u = Number(e[2]);
    if (s >= 1 && s <= 16 && u >= s && u <= 16)
      return { start: s, end: u };
  }
  const o = n.match(/tiet\s*(?:bd|bat\s*dau)?\s*:?\s*(\d{1,2})[^0-9]{0,20}(?:so\s*tiet\s*:?\s*(\d{1,2})|\((\d{1,2})\s*tiet\))/i);
  if (o) {
    const s = Number(o[1]), u = Number(o[2] || o[3]);
    if (s >= 1 && u >= 1 && s + u - 1 <= 16)
      return { start: s, end: s + u - 1 };
  }
  const a = n.match(/tiet\s*:?\s*(\d{1,2}(?:\s*,\s*\d{1,2})+)/i);
  if (a) {
    const s = a[1].split(",").map((u) => Number(u.trim())).filter((u) => u >= 1 && u <= 16);
    if (s.length > 0)
      return { start: Math.min(...s), end: Math.max(...s) };
  }
  const i = n.match(/tiet\s*:?\s*([1-9]{2,5})\b/i);
  if (i) {
    const s = i[1].split("").map(Number);
    if (s.every((f, r) => r === 0 || f === s[r - 1] + 1))
      return { start: s[0], end: s[s.length - 1] };
  }
  const c = n.match(/tiet\s*:?\s*(\d{1,2})\b/i);
  if (c) {
    const s = Number(c[1]);
    if (s >= 1 && s <= 16)
      return { start: s, end: s };
  }
  return null;
}
function Et(t) {
  const n = t.match(
    /(?:^|[\s,;|(])(?:ph[oò]ng(?:\s+h[oọ]c)?|p\.|room)\s*:?\s*([^,;|\n]+)/i
  );
  if (!n) return "";
  let e = n[1].replace(/\b(?:gi[aả]ng\s*vi[eê]n|gv|tu[aầ]n|t[uừ]\s*ng[aà]y|ng[aà]y|\d{1,2}\/\d{1,2}).*$/i, "").replace(/^[\s.:;\-]+|[\s.:;\-]+$/g, "").trim();
  return !e || /^[\s._\-/]+$/.test(e) ? "" : e;
}
function Ht(t) {
  const n = t.match(
    /(?:^|[\s,;|(])(?:gi[aả]ng\s*vi[eê]n|cbgd|gv\.?)\s*:?\s*([^,;|\n]+)/i
  );
  if (!n) return "";
  const e = n[1].replace(/\b(?:ph[oò]ng|p\.|room|tu[aầ]n|t[uừ]\s*ng[aà]y|ng[aà]y|\d{1,2}[\/.\-]\d{1,2}).*$/i, "").replace(/^[\s.:;\-]+|[\s.:;\-]+$/g, "").trim();
  return !e || /^[\s._\-/]+$/.test(e) ? "" : e;
}
function I(t) {
  const n = t.trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if (!n) return null;
  const e = Number(n[1]), o = Number(n[2]);
  let a = Number(n[3]);
  if (a < 100 && (a += 2e3), o < 1 || o > 12 || e < 1 || e > 31 || a < 2e3 || a > 2100) return null;
  const i = new Date(a, o - 1, e);
  return Number.isNaN(i.getTime()) ? null : i.getTime();
}
function Ot(t) {
  const n = [], e = /(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})\s*(?:->|-->|=>|-|–|—|đến|den|to)\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/gi;
  let o;
  for (; (o = e.exec(t)) !== null; ) {
    const a = I(o[1]), i = I(o[2]);
    a !== null && i !== null && n.push({
      startMs: Math.min(a, i),
      endMs: Math.max(a, i)
    });
  }
  if (n.length === 0) {
    const a = /\b(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})\b/g, i = [];
    for (; (o = a.exec(t)) !== null; ) {
      const c = I(o[1]);
      c !== null && i.push(c);
    }
    i.length === 1 ? n.push({ startMs: i[0], endMs: i[0] }) : i.length >= 2 && n.push({ startMs: Math.min(...i), endMs: Math.max(...i) });
  }
  return n;
}
function Dt(t) {
  const n = z(t), e = /* @__PURE__ */ new Set(), o = t.match(/(?:^|[\s,:;(])([0-9\-_]{8,25})(?=$|[\s,;)])/);
  if (o && o[1].includes("-")) {
    const c = o[1];
    for (let s = 0; s < c.length; s++)
      c[s] !== "-" && c[s] !== "_" && e.add(s + 1);
    if (e.size > 0) return Array.from(e).sort((s, u) => s - u);
  }
  const a = /tuan\s*:?\s*(\d{1,2})\s*(?:->|=>|-|–|den|to)\s*(\d{1,2})/gi;
  let i;
  for (; (i = a.exec(n)) !== null; ) {
    const c = Number(i[1]), s = Number(i[2]);
    if (c >= 1 && s >= c && s <= 52)
      for (let u = c; u <= s; u++) e.add(u);
  }
  if (e.size === 0) {
    const c = n.match(/tuan\s*:?\s*(\d{1,2}(?:\s*,\s*\d{1,2})+)/i);
    if (c)
      for (const s of c[1].split(",")) {
        const u = Number(s.trim());
        u >= 1 && u <= 52 && e.add(u);
      }
  }
  return Array.from(e).sort((c, s) => c - s);
}
function xt(t) {
  const n = t.match(
    /\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?\s*(?:->|-|–|đến|den|to)\s*\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?/i
  );
  if (n) return n[0].trim();
  const e = t.match(/tu[aầ]n\s*:?\s*([^,;|\n]+)/i);
  if (e) return `Tuần ${e[1].trim()}`;
  const o = t.match(/(?:^|[\s,:;(])([0-9\-_]{8,25})(?=$|[\s,;)])/);
  return o && o[1].includes("-") ? `Tuần ${o[1]}` : "";
}
function q(t, n, e = ", ") {
  const o = t.split(e).map((i) => i.trim()).filter(Boolean), a = n.trim();
  return a && !o.some((i) => i.toLowerCase() === a.toLowerCase()) && o.push(a), o.join(e);
}
function Lt(t, n) {
  const e = [...t];
  for (const o of n)
    e.some((a) => a.startMs === o.startMs && a.endMs === o.endMs) || e.push(o);
  return e.sort((o, a) => o.startMs - a.startMs);
}
function Kt(t, n) {
  return Array.from(/* @__PURE__ */ new Set([...t, ...n])).sort((e, o) => e - o);
}
function It(t) {
  const n = Rt(t || ""), e = /* @__PURE__ */ new Map(), o = [];
  for (const a of n) {
    const i = Pt(a), c = Ut(a);
    if (i !== null && c !== null) {
      const s = `${i}-${c.start}-${c.end}`, u = Et(a), f = Ht(a), r = xt(a), h = Ot(a), d = Dt(a), l = e.get(s);
      l ? (l.room = q(l.room, u), l.lecturer = q(l.lecturer, f), l.weeksText = q(l.weeksText, r, "; "), l.dateRanges = Lt(l.dateRanges, h), l.weekNumbers = Kt(l.weekNumbers, d), l.rawText.includes(a) || (l.rawText = `${l.rawText}
${a}`)) : e.set(s, {
        dayOfWeek: i,
        dayLabel: Tt[i] || `Thứ ${i}`,
        startPeriod: c.start,
        endPeriod: c.end,
        periodCount: c.end - c.start + 1,
        room: u,
        lecturer: f,
        weeksText: r,
        dateRanges: h,
        weekNumbers: d,
        rawText: a
      });
    } else
      o.push(a);
  }
  return { sessions: Array.from(e.values()), unparsedLines: o };
}
function qt(t, n) {
  for (const e of t)
    for (const o of n)
      if (e.startMs <= o.endMs && o.startMs <= e.endMs)
        return !0;
  return !1;
}
function Gt(t, n) {
  const e = new Set(n);
  return t.some((o) => e.has(o));
}
function Ft(t, n) {
  return t.dayOfWeek !== n.dayOfWeek || !(t.startPeriod <= n.endPeriod && n.startPeriod <= t.endPeriod) ? !1 : t.dateRanges.length > 0 && n.dateRanges.length > 0 ? qt(t.dateRanges, n.dateRanges) : t.weekNumbers.length > 0 && n.weekNumbers.length > 0 ? Gt(t.weekNumbers, n.weekNumbers) : !0;
}
function Wt(t, n) {
  for (const e of t)
    for (const o of n)
      if (Ft(e, o)) return !0;
  return !1;
}
const Bt = ["armed", "waiting_open", "running"], V = 9e4, ot = 10 * 6e4, zt = 25e3;
function y(t) {
  return Bt.includes(t.status);
}
const at = { drop: 0, swap: 1, add: 2 };
function Vt(t) {
  return [...t].sort((n, e) => at[n.action] - at[e.action]);
}
function P(t) {
  return String(t ?? "").trim().replace(/^0+(?=\d)/, "").toLowerCase();
}
function Y(t, n, e) {
  if (!t) return null;
  if (t.id_to_hoc) {
    const a = e.find((i) => i.id_to_hoc === t.id_to_hoc);
    if (a) return a;
  }
  const o = e.filter(
    (a) => a.ma_mon === n && P(a.nhom_to) === P(t.nhom_to)
  );
  if (o.length === 0) return null;
  if (t.to) {
    const a = o.find((i) => P(i.to) === P(t.to));
    if (a) return a;
  }
  return o[0];
}
function Yt(t, n) {
  var e;
  if ((e = t.previous) != null && e.id_to_hoc) {
    const o = n.find((a) => a.to_hoc.id_to_hoc === t.previous.id_to_hoc);
    if (o) return o;
  }
  return n.find((o) => o.to_hoc.ma_mon === t.ma_mon);
}
function st(t) {
  return { id_to_hoc: t.id_to_hoc, nhom_to: t.nhom_to, to: t.to || void 0 };
}
function lt(t, n) {
  if (!t.fallbackMode || t.fallbackMode === "none") return [];
  const e = [];
  for (const o of t.fallbacks || []) {
    const a = Y(o, t.ma_mon, n);
    a && !e.some((i) => i.id_to_hoc === a.id_to_hoc) && e.push(a);
  }
  return e;
}
const U = /* @__PURE__ */ new Map();
function rt(t) {
  const n = `${t.id_to_hoc}|${t.tkb || ""}`;
  let e = U.get(n);
  return e || (e = It(t.tkb).sessions, U.size > 5e3 && U.clear(), U.set(n, e)), e;
}
function Jt(t, n, e, o) {
  const a = new Set(
    n.items.filter((s) => s.action === "drop" && s.status === "pending").map((s) => s.ma_mon)
  ), i = new Map(
    n.items.filter((s) => s.action !== "drop" && s.status === "pending" && s.key !== t.key).map((s) => [s.ma_mon, s])
  ), c = [];
  for (const s of o) {
    const u = s.to_hoc.ma_mon;
    u === t.ma_mon || a.has(u) || i.has(u) || c.push(s.to_hoc);
  }
  for (const [s, u] of i) {
    if (s === t.ma_mon) continue;
    const f = Y(u.target, s, e);
    f && c.push(f);
  }
  return c;
}
function Xt(t, n, e, o, a) {
  var d;
  const i = t.fallbackMode || "none";
  if (i === "none") return [];
  const c = /* @__PURE__ */ new Set();
  a && c.add(a.id_to_hoc);
  const s = o.find((l) => l.to_hoc.ma_mon === t.ma_mon);
  s && c.add(s.to_hoc.id_to_hoc), (d = t.previous) != null && d.id_to_hoc && c.add(t.previous.id_to_hoc);
  const u = [];
  for (const l of lt(t, e))
    c.has(l.id_to_hoc) || (c.add(l.id_to_hoc), u.push(l));
  if (i !== "auto") return u;
  const r = Jt(t, n, e, o).flatMap(rt), h = e.filter(
    (l) => l.ma_mon === t.ma_mon && !c.has(l.id_to_hoc) && l.enable !== !1 && Number(l.sl_cl) > 0
  ).filter((l) => {
    const p = rt(l);
    return p.length === 0 ? !1 : !Wt(p, r);
  }).sort((l, p) => Number(p.sl_cl) - Number(l.sl_cl));
  return [...u, ...h];
}
function b(t, n, e, o) {
  t.log = [...t.log, { at: o, text: n, level: e }].slice(-80), t.lastMessage = n;
}
function Qt(t) {
  if (!t.items.every((o) => o.status !== "pending")) return t.status;
  const e = t.items.filter((o) => o.status === "success" || o.status === "skipped").length;
  return e === t.items.length ? "completed" : e === 0 ? "failed" : "partial";
}
async function Zt(t, n) {
  var u;
  const e = { ...t, items: t.items.map((f) => ({ ...f })), log: [...t.log] }, o = n.now();
  e.lastCheckAt = o;
  let a;
  try {
    a = await n.loadState();
  } catch (f) {
    const r = f instanceof Error ? f.message : "Không tải được trạng thái cổng đăng ký";
    return b(e, `Lỗi khi kiểm tra cổng: ${r}`, "error", o), e.status === "armed" && (e.status = "waiting_open"), e;
  }
  if (!a.open)
    return e.status !== "waiting_open" ? b(
      e,
      `Cổng chưa mở${a.message ? ` (${a.message})` : ""} — tiếp tục chờ...`,
      "info",
      o
    ) : e.lastMessage = `Cổng chưa mở${a.message ? ` (${a.message})` : ""} — đang chờ...`, e.status = "waiting_open", e;
  e.status !== "running" && (e.status = "running", e.startedAt = e.startedAt ?? o, b(e, `Cổng đã mở (${a.sections.length} nhóm học phần). Bắt đầu thực hiện kế hoạch.`, "success", o));
  let i = [...a.registered];
  const c = Math.max(350, (a.rateLimitMinIntervalSec || 0) * 1e3 + 150);
  let s = !0;
  for (const f of Vt(e.items)) {
    if (f.status !== "pending") continue;
    const r = e.items.find((m) => m.key === f.key), h = n.now();
    if (r.action === "drop") {
      const m = Yt(r, i);
      if (m != null && m.to_hoc.ten_mon && r.ten_mon === r.ma_mon && (r.ten_mon = m.to_hoc.ten_mon), !m) {
        r.status = "skipped", r.message = "Môn này không còn trong kết quả đăng ký — bỏ qua.", r.doneAt = h, b(e, `${r.ten_mon}: ${r.message}`, "info", h);
        continue;
      }
      if (!m.enable_xoa) {
        r.status = "failed", r.message = m.dien_giai_enable_xoa || "Cổng không cho phép hủy môn này.", r.doneAt = h, b(e, `${r.ten_mon}: ${r.message}`, "error", h);
        continue;
      }
      s || await n.sleep(c), s = !1, r.attempts++;
      const k = await n.submit(m.to_hoc.id_to_hoc, !1);
      it(e, r, k, n.now()), k.success && (i = i.filter((L) => L.to_hoc.id_to_hoc !== m.to_hoc.id_to_hoc));
      continue;
    }
    const d = Y(r.target, r.ma_mon, a.sections), l = d || a.sections.find((m) => m.ma_mon === r.ma_mon);
    l != null && l.ten_mon && (!r.ten_mon || r.ten_mon === r.ma_mon) && (r.ten_mon = l.ten_mon), a.subjectNames[r.ma_mon] && r.ten_mon === r.ma_mon && (r.ten_mon = a.subjectNames[r.ma_mon]);
    const p = lt(r, a.sections), _ = i.find((m) => m.to_hoc.ma_mon === r.ma_mon), w = d && (d.is_dk || (_ == null ? void 0 : _.to_hoc.id_to_hoc) === d.id_to_hoc) && d || p.find((m) => (_ == null ? void 0 : _.to_hoc.id_to_hoc) === m.id_to_hoc);
    if (w) {
      r.status = "skipped", r.message = `Đã có sẵn nhóm ${w.nhom_to} trong kết quả đăng ký.`, r.usedSection = { ...st(w), isFallback: w !== d }, r.doneAt = h, b(e, `${r.ten_mon}: ${r.message}`, "info", h);
      continue;
    }
    const M = [];
    d && M.push({ sec: d, isFallback: !1 });
    for (const m of Xt(r, e, a.sections, i, d))
      M.push({ sec: m, isFallback: !0 });
    const g = [];
    d || g.push(`không thấy nhóm chính N${((u = r.target) == null ? void 0 : u.nhom_to) ?? "?"}`);
    let N = !1, A = null;
    for (const m of M) {
      if (Number(m.sec.sl_cl) <= 0) {
        g.push(`N${m.sec.nhom_to} hết chỗ (${m.sec.sl_dk}/${m.sec.sl_cp})`);
        continue;
      }
      s || await n.sleep(c), s = !1;
      const k = await n.submit(m.sec.id_to_hoc, !0);
      if (A = k, k.success) {
        N = !0, r.attempts++, r.usedSection = { ...st(m.sec), isFallback: m.isFallback }, it(
          e,
          r,
          m.isFallback ? {
            ...k,
            message: `Dùng nhóm dự phòng N${m.sec.nhom_to}${g.length ? ` (${g.join("; ")})` : ""} · ${k.message}`
          } : k,
          n.now()
        ), i = i.filter((L) => L.to_hoc.ma_mon !== r.ma_mon), i.push({
          id_kqdk: "local",
          ngay_dang_ky: (/* @__PURE__ */ new Date()).toISOString(),
          enable_xoa: !0,
          to_hoc: m.sec
        });
        break;
      }
      if (g.push(`N${m.sec.nhom_to}: ${k.message}`), k.requiresOtp) break;
    }
    if (N) continue;
    r.attempts++, r.message = `${g.join("; ") || "Không có nhóm phù hợp"} — sẽ thử lại.`;
    const pt = A && !A.success && !A.transient ? Math.min(e.maxAttemptsPerItem, 3) : e.maxAttemptsPerItem;
    A != null && A.requiresOtp || r.attempts >= pt ? (r.status = "failed", r.doneAt = h, r.message = `Thất bại sau ${r.attempts} lần: ${g.join("; ") || "không có nhóm phù hợp"}`, b(e, `${r.ten_mon}: ${r.message}`, "error", h)) : r.attempts === 1 && b(e, `${r.ten_mon}: ${r.message}`, "info", h);
  }
  if (e.status = Qt(e), !y(e)) {
    e.completedAt = n.now();
    const f = e.items.filter((d) => d.status === "success").length, r = e.items.filter((d) => d.status === "skipped").length, h = e.items.filter((d) => d.status === "failed").length;
    b(
      e,
      `Hoàn tất: ${f} thành công, ${r} bỏ qua, ${h} thất bại.`,
      h > 0 ? "error" : "success",
      e.completedAt
    );
  }
  return e;
}
function it(t, n, e, o) {
  const a = n.action === "drop" ? "Hủy" : n.action === "swap" ? "Đổi nhóm" : "Đăng ký";
  if (e.success) {
    n.status = "success", n.doneAt = o, n.message = e.prerequisiteWarning ? `${e.message} · ${e.prerequisiteWarning}` : e.message, b(t, `${a} ${n.ten_mon} (${n.ma_mon}${n.usedSection || n.target ? ` - N${(n.usedSection || n.target).nhom_to}` : ""}): ${n.message}`, "success", o);
    return;
  }
  n.message = e.message;
  const i = e.transient ? t.maxAttemptsPerItem : Math.min(t.maxAttemptsPerItem, 3);
  e.requiresOtp || n.attempts >= i ? (n.status = "failed", n.doneAt = o, b(t, `${a} ${n.ten_mon} thất bại: ${e.message}`, "error", o)) : b(t, `${a} ${n.ten_mon} chưa được (${e.message}) — sẽ thử lại.`, "info", o);
}
function jt(t, n) {
  return n > t.openAt + t.waitWindowMin * 6e4;
}
function te(t, n) {
  const e = { ...t, items: t.items.map((a) => ({ ...a })), log: [...t.log] };
  for (const a of e.items)
    a.status === "pending" && (a.status = "failed", a.doneAt = n, a.message = a.message || "Hết thời gian chờ cổng mở.");
  const o = e.items.some((a) => a.status === "success");
  return e.status = e.status === "waiting_open" || e.status === "armed" ? "expired" : o ? "partial" : "failed", e.completedAt = n, b(e, `Hết thời gian chờ (${e.waitWindowMin} phút sau giờ hẹn).`, "error", n), e;
}
function ee(t, n, e = 0) {
  const o = n - t.openAt, a = o < 3 * 6e4 ? 2e3 : o < 15 * 6e4 ? 5e3 : 1e4, i = Math.floor(Math.random() * 600);
  return Math.max(a, e * 1e3 + 200) + i;
}
const G = "humg_dkhp_sched_plans_v1", J = "humg_dkhp_sched_cred_v1_";
function T() {
  var t;
  return typeof chrome < "u" && !!((t = chrome.storage) != null && t.local);
}
async function v() {
  return T() ? (await chrome.storage.local.get([G]))[G] || [] : [];
}
async function ne(t) {
  T() && await chrome.storage.local.set({ [G]: t });
}
let ct = Promise.resolve();
function X(t) {
  const n = ct.then(async () => {
    const e = await v(), { plans: o, result: a } = t(e);
    return await ne(o), a;
  });
  return ct = n.catch(() => {
  }), n;
}
function S(t, n) {
  return X((e) => {
    const o = e.findIndex((c) => c.id === t);
    if (o < 0) return { plans: e, result: null };
    const a = n(e[o]), i = [...e];
    return i[o] = a, { plans: i, result: a };
  });
}
async function ft(t) {
  if (!T()) return null;
  const n = J + t;
  return (await chrome.storage.local.get([n]))[n] || null;
}
async function Q(t, n) {
  T() && await chrome.storage.local.set({ [J + t]: n });
}
async function oe(t) {
  T() && await chrome.storage.local.remove(J + t);
}
const F = "humg_bridge_session_v1", x = "https://daotaodaihoc.humg.edu.vn/*";
async function W(t) {
  var n;
  try {
    (n = chrome.storage) != null && n.session && await chrome.storage.session.set({ [F]: t });
  } catch {
  }
}
async function ae() {
  var t;
  try {
    return (t = chrome.storage) != null && t.session && (await chrome.storage.session.get([F]))[F] || null;
  } catch {
    return null;
  }
}
async function dt() {
  var t;
  try {
    const n = await chrome.tabs.query({ url: x });
    for (const e of n)
      if (e.id !== void 0)
        try {
          const o = await chrome.tabs.sendMessage(e.id, {
            type: "HUMG_GET_SESSION"
          });
          if ((t = o == null ? void 0 : o.snapshot) != null && t.currentUserRaw)
            return await W(o.snapshot), o.snapshot;
        } catch {
        }
  } catch {
  }
  return ae();
}
async function Z() {
  await dt();
  const t = chrome.runtime.getURL("workspace.html"), n = await chrome.tabs.query({ url: t });
  if (n.length > 0 && n[0].id !== void 0) {
    await chrome.tabs.update(n[0].id, { active: !0 }), n[0].windowId !== void 0 && await chrome.windows.update(n[0].windowId, { focused: !0 }).catch(() => {
    });
    return;
  }
  await chrome.tabs.create({ url: t, active: !0 });
}
async function se() {
  const t = await chrome.tabs.query({ url: x });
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
  Z().catch(() => {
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
  return (t == null ? void 0 : t.type) === "HUMG_SYNC_SESSION" && t.snapshot ? (W(t.snapshot).then(() => ce(t.snapshot)).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_ARM" && t.plan && t.credentials ? (re(t.plan, t.credentials).then(() => e({ ok: !0 })).catch((o) => e({ ok: !1, error: String((o == null ? void 0 : o.message) || o) })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_CANCEL" && t.id ? (gt(String(t.id)).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_REMOVE" && t.id ? (ie(String(t.id)).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_RUN_NOW" && t.id ? (S(String(t.id), (o) => ({ ...o, openAt: Math.min(o.openAt, Date.now()) })).then(() => R()).catch(() => {
  }), e({ ok: !0 }), !0) : (t == null ? void 0 : t.type) === "HUMG_REQUEST_SESSION" ? (dt().then((o) => e({ snapshot: o })).catch(() => e({ snapshot: null })), !0) : (t == null ? void 0 : t.type) === "HUMG_UPDATE_TOKEN_IN_PORTAL" && t.currentUserRaw ? (chrome.tabs.query({ url: x }).then((o) => {
    for (const a of o)
      a.id !== void 0 && chrome.tabs.sendMessage(a.id, {
        type: "HUMG_SET_CURRENT_USER",
        currentUserRaw: t.currentUserRaw
      }).catch(() => {
      });
    e({ ok: !0 });
  }).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_OPEN_WORKSPACE" ? ((t.snapshot ? W(t.snapshot) : Promise.resolve()).then(() => Z()).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_FOCUS_PORTAL" ? (se().then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : !1;
});
chrome.notifications.onClicked.addListener(() => {
  Z().catch(() => {
  });
});
const j = "humg-sched-wake-", D = "humg-sched-pre-", B = "humg-sched-heartbeat", H = /* @__PURE__ */ new Set();
function O(t, n) {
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
const mt = (t) => new Promise((n) => setTimeout(n, t));
async function ut(t, n) {
  const e = Date.now() + t;
  for (; Date.now() < e; )
    await mt(Math.min(1e4, Math.max(0, e - Date.now()))), await S(n, (o) => ({ ...o, runnerHeartbeatAt: Date.now() })).catch(() => null);
}
async function C() {
  const n = (await v()).filter(y), e = Date.now();
  for (const o of n) {
    const a = Math.max(e + 1e3, o.openAt - V);
    await chrome.alarms.create(j + o.id, { when: a }), o.openAt - ot > e && await chrome.alarms.create(D + o.id, { when: o.openAt - ot });
  }
  n.length > 0 ? await chrome.alarms.create(B, { periodInMinutes: 1 }) : await chrome.alarms.clear(B);
}
async function tt() {
  const t = await v(), n = new Set(t.map((e) => e.scopeKey));
  for (const e of n)
    t.some((o) => o.scopeKey === e && y(o)) || await oe(e);
}
async function re(t, n) {
  if (!t.authorizedAt) throw new Error("Kế hoạch chưa được xác nhận ủy quyền.");
  const e = ht(n);
  if (!e || e !== t.scopeKey)
    throw new Error("Phiên đăng nhập không khớp với mã sinh viên của kế hoạch.");
  await Q(t.scopeKey, { ...n, savedAt: Date.now() });
  const o = Date.now();
  await X((a) => {
    const i = a.map(
      (c) => c.scopeKey === t.scopeKey && y(c) && c.id !== t.id ? {
        ...c,
        status: "cancelled",
        completedAt: o,
        log: [...c.log, { at: o, text: "Đã thay bằng kế hoạch mới.", level: "info" }]
      } : c
    );
    return { plans: [t, ...i.filter((c) => c.id !== t.id)].slice(0, 20), result: null };
  }), await C(), t.openAt - V <= Date.now() && R();
}
async function gt(t) {
  await S(
    t,
    (n) => y(n) ? {
      ...n,
      status: "cancelled",
      completedAt: Date.now(),
      log: [...n.log, { at: Date.now(), text: "Đã hủy kế hoạch theo yêu cầu.", level: "info" }]
    } : n
  ), await chrome.alarms.clear(j + t), await chrome.alarms.clear(D + t), await tt(), await C();
}
async function ie(t) {
  const n = (await v()).find((e) => e.id === t);
  n && y(n) && await gt(t), await X((e) => ({ plans: e.filter((o) => o.id !== t), result: null })), await tt();
}
async function ce(t) {
  if (!(t != null && t.currentUserRaw)) return;
  const n = ht(t);
  if (!n || !(await v()).some((a) => a.scopeKey === n && y(a))) return;
  const o = await ft(n);
  (o == null ? void 0 : o.currentUserRaw) !== t.currentUserRaw && await Q(n, {
    currentUserRaw: t.currentUserRaw,
    currentUserInfoRaw: t.currentUserInfoRaw ?? (o == null ? void 0 : o.currentUserInfoRaw) ?? null,
    idpc: t.idpc ?? (o == null ? void 0 : o.idpc) ?? null,
    nganh: t.nganh ?? (o == null ? void 0 : o.nganh) ?? null,
    settingDangNhapRaw: t.settingDangNhapRaw ?? (o == null ? void 0 : o.settingDangNhapRaw) ?? null,
    savedAt: Date.now()
  });
}
function _t(t) {
  return Nt({
    getCredentials: () => ft(t),
    onCredentialsRefreshed: async (n) => {
      await Q(t, n);
      const e = await chrome.tabs.query({ url: x }).catch(() => []);
      for (const o of e)
        o.id !== void 0 && chrome.tabs.sendMessage(o.id, { type: "HUMG_SET_CURRENT_USER", currentUserRaw: n.currentUserRaw }).catch(() => {
        });
    }
  });
}
async function ue(t) {
  const n = (await v()).find((o) => o.id === t);
  if (!n || !y(n)) return;
  const e = await _t(n.scopeKey).checkSession();
  await S(t, (o) => ({
    ...o,
    log: [
      ...o.log,
      {
        at: Date.now(),
        text: e.ok ? "Kiểm tra trước giờ mở: phiên đăng nhập hợp lệ." : `Kiểm tra trước giờ mở THẤT BẠI: ${e.message}`,
        level: e.ok ? "success" : "error"
      }
    ].slice(-80)
  })), e.ok || O(
    "HUMG ĐKHP: Cần đăng nhập lại trước giờ mở cổng!",
    `${e.message} Hãy mở daotaodaihoc.humg.edu.vn và đăng nhập — extension sẽ tự cập nhật phiên cho kế hoạch.`
  );
}
async function R() {
  const t = await v(), n = Date.now();
  for (const e of t)
    y(e) && (e.openAt - V > n || H.has(e.id) || e.runnerHeartbeatAt && n - e.runnerHeartbeatAt < zt || he(e.id));
}
async function he(t) {
  if (!H.has(t)) {
    H.add(t);
    try {
      let n = await S(t, (c) => ({ ...c, runnerHeartbeatAt: Date.now() }));
      if (!n || !y(n)) return;
      if (!n.authorizedAt) {
        await S(t, (c) => ({ ...c, status: "failed", lastMessage: "Thiếu xác nhận ủy quyền." }));
        return;
      }
      const e = n.openAt - Date.now();
      e > 0 && await ut(e, t);
      const o = _t(n.scopeKey);
      let a = 0, i = !1;
      for (; ; ) {
        if (n = (await v()).find((f) => f.id === t) || null, !n || !y(n)) return;
        if (jt(n, Date.now())) {
          const f = te(n, Date.now());
          await S(t, (r) => y(r) ? { ...f, runnerHeartbeatAt: void 0 } : r), O("HUMG ĐKHP: Kế hoạch hẹn giờ đã hết thời gian chờ", f.lastMessage || "");
          return;
        }
        const c = await Zt(n, {
          loadState: async () => {
            const f = await o.loadRegistrationState();
            return a = f.rateLimitMinIntervalSec, f;
          },
          submit: (f, r) => o.submit(f, r),
          sleep: mt,
          now: () => Date.now()
        }), s = await S(
          t,
          (f) => f.status === "cancelled" ? f : { ...c, runnerHeartbeatAt: Date.now() }
        );
        if (!s || !y(s)) {
          if (s && s.status !== "cancelled") {
            const f = s.items.filter((h) => h.status === "success").length, r = s.items.filter((h) => h.status === "failed").length;
            O(
              r === 0 ? "HUMG ĐKHP: Đã tự đăng ký theo kế hoạch!" : "HUMG ĐKHP: Kế hoạch hoàn tất có lỗi",
              `${f} thành công · ${r} thất bại. Mở tab ĐKHP Thông Minh để xem chi tiết.`
            );
          }
          return;
        }
        s.status === "running" && !i && (i = !0, O("HUMG ĐKHP: Cổng đã mở — đang tự đăng ký", s.label));
        const u = s.status === "running" ? Math.max(2500, a * 1e3 + 300) : ee(s, Date.now(), a);
        await ut(u, t);
      }
    } catch (n) {
      await S(t, (e) => ({
        ...e,
        runnerHeartbeatAt: void 0,
        log: [...e.log, { at: Date.now(), text: `Lỗi bộ chạy nền: ${String((n == null ? void 0 : n.message) || n)}`, level: "error" }].slice(-80)
      })).catch(() => null);
    } finally {
      H.delete(t), await tt().catch(() => {
      }), await C().catch(() => {
      });
    }
  }
}
chrome.alarms.onAlarm.addListener((t) => {
  if (t.name.startsWith(D)) {
    ue(t.name.slice(D.length));
    return;
  }
  (t.name.startsWith(j) || t.name === B) && R();
});
chrome.runtime.onStartup.addListener(() => {
  C().then(R);
});
chrome.runtime.onInstalled.addListener(() => {
  C().then(R);
});
