var wt = Object.defineProperty;
var bt = (t, n, e) => n in t ? wt(t, n, { enumerable: !0, configurable: !0, writable: !0, value: e }) : t[n] = e;
var I = (t, n, e) => bt(t, typeof n != "symbol" ? n + "" : n, e);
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
  return Array.from({ length: 10 }, (s, o) => n[(t + o * e) % n.length]);
}
function St(t, n) {
  const e = Mt(n).reverse(), s = Array.from(t, (i) => i.charCodeAt(0)), o = [];
  for (; o.length < s.length; )
    o.push(...e);
  return s.map((i, c) => i ^ o[c]);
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
  for (let s = 0; s < n.length; s++)
    e += String.fromCharCode(n[s]);
  return btoa(e);
}
function et(t, n) {
  let e = vt(t);
  if (!e) return null;
  e.length > 22 && (e = e.slice(0, 22));
  const s = ((u) => Math.ceil(Math.random() * u)), o = Date.now() - 0, i = `${s(89) + 10}${o}${s(89) + 10}${e}`, c = s(31), a = [c + 32, ...St(i, c)].map((u) => String.fromCharCode(u)).join("");
  return At(a);
}
const nt = "https://daotaodaihoc.humg.edu.vn";
class $ extends Error {
  constructor(e, s = 0, o = !1) {
    super(e);
    I(this, "status");
    I(this, "requiresOtp");
    this.status = s, this.requiresOtp = o;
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
function H(t) {
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}
function ht(t) {
  const n = H(t == null ? void 0 : t.currentUserRaw);
  return n != null && n.userName ? String(n.userName) : null;
}
function Nt(t) {
  const n = t.fetchImpl ?? ((...a) => fetch(...a));
  async function e(a) {
    var p;
    const u = H(a.currentUserRaw);
    if (!(u != null && u.refresh_token)) return null;
    const l = `${nt}/api/auth/login`, r = {
      "Content-Type": "application/x-www-form-urlencoded",
      idpc: a.idpc ?? u.idpc ?? "0"
    }, h = et(l);
    h && (r.ua = h);
    const d = await n(l, {
      method: "POST",
      headers: r,
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: u.refresh_token }).toString()
    });
    if (!d.ok) return null;
    const f = await d.json().catch(() => null);
    if (!(f != null && f.access_token)) return null;
    const m = {
      ...a,
      currentUserRaw: JSON.stringify({ ...u, ...f }),
      savedAt: Date.now()
    };
    return await ((p = t.onCredentialsRefreshed) == null ? void 0 : p.call(t, m)), m;
  }
  async function s(a, u, l = !1) {
    const r = await t.getCredentials(), h = H(r == null ? void 0 : r.currentUserRaw);
    if (!r || !(h != null && h.access_token))
      throw new $("Không có phiên đăng nhập HUMG đã lưu cho kế hoạch hẹn giờ.", 401);
    const d = `${nt}/api/${a}`, f = {
      Authorization: `Bearer ${h.access_token}`,
      idpc: r.idpc ?? h.idpc ?? "0",
      "Content-Type": typeof u == "string" ? "text/plain;charset=UTF-8" : "application/json"
    }, m = et(d);
    m && (f.ua = m);
    const p = await n(d, {
      method: "POST",
      headers: f,
      body: typeof u == "string" ? u : JSON.stringify(u)
    });
    if (p.status === 412)
      throw new $("Cổng đào tạo yêu cầu xác thực OTP.", 412, !0);
    const w = await p.json().catch(() => null), M = String((w == null ? void 0 : w.message) || p.statusText || "").trim().toLowerCase();
    if (!l && (p.status === 401 || M === "expired" || M === "loggedoff")) {
      if (await e(r)) return s(a, u, !0);
      throw new $(
        "Phiên đăng nhập HUMG đã hết hạn / bị đăng xuất. Hãy đăng nhập lại trên daotaodaihoc.humg.edu.vn.",
        401
      );
    }
    if (!p.ok)
      throw new $((w == null ? void 0 : w.message) || `Lỗi máy chủ (${p.status})`, p.status);
    return w;
  }
  async function o() {
    var M;
    const a = await t.getCredentials();
    let u = 0;
    const l = H(a == null ? void 0 : a.settingDangNhapRaw), r = Array.isArray(l) ? l[0] : l;
    r != null && r.gioi_han_dkmh_bat && (u = Number(r.gioi_han_dkmh_khoang_cach_giay) || 0);
    const [h, d] = await Promise.all([
      s("dkmh/w-locdsnhomto", {
        is_CVHT: !1,
        additional: { paging: { limit: 99999, page: 1 }, ordering: [{ name: "", order_type: "" }] }
      }).catch((_) => ({ __error: _ })),
      s("dkmh/w-locdskqdkmhsinhvien", { is_CVHT: !1, is_Clear: !1 }).catch(() => null)
    ]);
    if (h != null && h.__error) {
      const _ = h.__error;
      if (_ instanceof $ && (_.status === 401 || _.requiresOtp)) throw _;
    }
    const f = (h == null ? void 0 : h.data) || {}, m = Array.isArray(f.ds_nhom_to) ? f.ds_nhom_to : [], p = {};
    for (const _ of f.ds_mon_hoc || []) p[_.ma] = _.ten;
    const w = (((M = d == null ? void 0 : d.data) == null ? void 0 : M.ds_kqdkmh) || []).filter(
      (_) => {
        var N;
        return (_ == null ? void 0 : _.ngay_dang_ky) && ((N = _ == null ? void 0 : _.to_hoc) == null ? void 0 : N.id_to_hoc);
      }
    );
    return {
      open: !!f.trong_thoi_gian_dang_ky && m.length > 0,
      hocKy: f.hoc_ky_dang_ky,
      sections: m,
      subjectNames: p,
      registered: w,
      message: (h == null ? void 0 : h.__error) instanceof Error ? h.__error.message : (h == null ? void 0 : h.message) || f.dien_giai_enable_chung || void 0,
      rateLimitMinIntervalSec: u
    };
  }
  async function i(a, u) {
    const l = await t.getCredentials(), r = Number((l == null ? void 0 : l.nganh) || 1) || 1;
    try {
      const h = await s("dkmh/w-xulydkmhsinhvien", {
        filter: { id_to_hoc: a, is_checked: u, sv_nganh: r }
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
      const a = await s("dkmh/w-locdskqdkmhsinhvien", { is_CVHT: !1, is_Clear: !1 });
      return (a == null ? void 0 : a.code) === 200 ? { ok: !0, message: "Phiên đăng nhập hợp lệ." } : { ok: !1, message: (a == null ? void 0 : a.message) || "Không xác minh được phiên đăng nhập." };
    } catch (a) {
      return { ok: !1, message: a instanceof Error ? a.message : "Lỗi kết nối" };
    }
  }
  return { post: s, loadRegistrationState: o, submit: i, checkSession: c };
}
const Ct = {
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
function Tt(t) {
  return t.replace(/&nbsp;/gi, " ").replace(/&rarr;|&#8594;/gi, "->").replace(/&gt;/gi, ">").replace(/&lt;/gi, "<").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'");
}
function Rt(t) {
  if (!t || !t.trim()) return [];
  const n = t.replace(/<hr\s*\/?>/gi, `
`).replace(/<br\s*\/?>/gi, `
`).replace(/<\/(div|p|li|tr)>/gi, `
`).replace(/<[^>]+>/g, " ");
  return Tt(n).split(`
`).map((e) => e.replace(/\s+/g, " ").trim()).filter(Boolean);
}
function Pt(t) {
  const n = z(t), e = n.match(/(?:^|[\s,;(|])(?:thu\s*|t)([2-7])(?=\b|[\s,;)|:])/i);
  if (e)
    return Number(e[1]);
  const s = [
    [/\bthu\s+hai\b|\bmonday\b|\bmon\b/, 2],
    [/\bthu\s+ba\b|\btuesday\b|\btue\b/, 3],
    [/\bthu\s+tu\b|\bwednesday\b|\bwed\b/, 4],
    [/\bthu\s+nam\b|\bthursday\b|\bthu\b(?!\s*[2-8])/, 5],
    [/\bthu\s+sau\b|\bfriday\b|\bfri\b/, 6],
    [/\bthu\s+bay\b|\bsaturday\b|\bsat\b/, 7],
    [/\bchu\s+nhat\b|\bcn\b|\bthu\s*8\b|\bt8\b|\bsunday\b|\bsun\b/, 8]
  ];
  for (const [o, i] of s)
    if (o.test(n)) return i;
  return null;
}
function Ut(t) {
  const n = z(t), e = n.match(
    /(?:tu\s+)?tiet\s*:?\s*(\d{1,2})\s*(?:->|-->|=>|-|–|—|\.\.|den(?:\s+tiet)?|to)\s*(\d{1,2})/i
  );
  if (e) {
    const a = Number(e[1]), u = Number(e[2]);
    if (a >= 1 && a <= 16 && u >= a && u <= 16)
      return { start: a, end: u };
  }
  const s = n.match(/tiet\s*(?:bd|bat\s*dau)?\s*:?\s*(\d{1,2})[^0-9]{0,20}(?:so\s*tiet\s*:?\s*(\d{1,2})|\((\d{1,2})\s*tiet\))/i);
  if (s) {
    const a = Number(s[1]), u = Number(s[2] || s[3]);
    if (a >= 1 && u >= 1 && a + u - 1 <= 16)
      return { start: a, end: a + u - 1 };
  }
  const o = n.match(/tiet\s*:?\s*(\d{1,2}(?:\s*,\s*\d{1,2})+)/i);
  if (o) {
    const a = o[1].split(",").map((u) => Number(u.trim())).filter((u) => u >= 1 && u <= 16);
    if (a.length > 0)
      return { start: Math.min(...a), end: Math.max(...a) };
  }
  const i = n.match(/tiet\s*:?\s*([1-9]{2,5})\b/i);
  if (i) {
    const a = i[1].split("").map(Number);
    if (a.every((l, r) => r === 0 || l === a[r - 1] + 1))
      return { start: a[0], end: a[a.length - 1] };
  }
  const c = n.match(/tiet\s*:?\s*(\d{1,2})\b/i);
  if (c) {
    const a = Number(c[1]);
    if (a >= 1 && a <= 16)
      return { start: a, end: a };
  }
  return null;
}
function Et(t) {
  const n = t.match(
    /(?:^|[\s,;|(])(?:ph[oò]ng(?:\s+h[oọ]c)?|ph\.?(?=\s|:)|p\.|room)\s*:?\s*([^,;|\n]+)/i
  );
  if (!n) return "";
  const e = n[1].replace(/\b(?:c[oơ]\s*s[oở]|cs\.?(?:\s*:|\s+|\d)|gi[aả]ng\s*vi[eê]n|gv|tu[aầ]n|t[uừ]\s*ng[aà]y|ng[aà]y|\d{1,2}\/\d{1,2}).*$/i, "").replace(/^[\s.:;\-]+|[\s.:;\-]+$/g, "").trim();
  return !e || /^[\s._\-/]+$/.test(e) ? "" : e;
}
function Ht(t) {
  const n = t.match(
    /(?:^|[\s,;|(])(?:c[oơ]\s*s[oở]\s*:?\s*|cs\.?\s*:\s*|cs\.?\s+|cs(?=\d))([^,;|\n]+)/i
  );
  if (!n) return "";
  const e = n[1].replace(/\b(?:ph[oò]ng|ph\.?(?=\s|:)|p\.|room|gi[aả]ng\s*vi[eê]n|cbgd|gv\.?|tu[aầ]n|t[uừ]\s*ng[aà]y|ng[aà]y|\d{1,2}[\/.\-]\d{1,2}).*$/i, "").replace(/^[\s.:;\-]+|[\s.:;\-]+$/g, "").trim();
  return !e || /^[\s._\-/]+$/.test(e) ? "" : `CS ${e}`;
}
function Ot(t) {
  const n = t.match(
    /(?:^|[\s,;|(])(?:gi[aả]ng\s*vi[eê]n|cbgd|gv\.?)\s*:?\s*([^,;|\n]+)/i
  );
  if (!n) return "";
  const e = n[1].replace(/\b(?:ph[oò]ng|ph\.?(?=\s|:)|p\.|room|c[oơ]\s*s[oở]|cs\.?(?:\s*:|\s+|\d)|tu[aầ]n|t[uừ]\s*ng[aà]y|ng[aà]y|\d{1,2}[\/.\-]\d{1,2}).*$/i, "").replace(/^[\s.:;\-]+|[\s.:;\-]+$/g, "").trim();
  return !e || /^[\s._\-/]+$/.test(e) ? "" : e;
}
function q(t) {
  const n = t.trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if (!n) return null;
  const e = Number(n[1]), s = Number(n[2]);
  let o = Number(n[3]);
  if (o < 100 && (o += 2e3), s < 1 || s > 12 || e < 1 || e > 31 || o < 2e3 || o > 2100) return null;
  const i = new Date(o, s - 1, e);
  return Number.isNaN(i.getTime()) ? null : i.getTime();
}
function Dt(t) {
  const n = [], e = /(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})\s*(?:->|-->|=>|-|–|—|đến|den|to)\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/gi;
  let s;
  for (; (s = e.exec(t)) !== null; ) {
    const o = q(s[1]), i = q(s[2]);
    o !== null && i !== null && n.push({
      startMs: Math.min(o, i),
      endMs: Math.max(o, i)
    });
  }
  if (n.length === 0) {
    const o = /\b(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})\b/g, i = [];
    for (; (s = o.exec(t)) !== null; ) {
      const c = q(s[1]);
      c !== null && i.push(c);
    }
    i.length === 1 ? n.push({ startMs: i[0], endMs: i[0] }) : i.length >= 2 && n.push({ startMs: Math.min(...i), endMs: Math.max(...i) });
  }
  return n;
}
function xt(t) {
  const n = z(t), e = /* @__PURE__ */ new Set(), s = t.match(/(?:^|[\s,:;(])([0-9\-_]{8,25})(?=$|[\s,;)])/);
  if (s && s[1].includes("-")) {
    const c = s[1];
    for (let a = 0; a < c.length; a++)
      c[a] !== "-" && c[a] !== "_" && e.add(a + 1);
    if (e.size > 0) return Array.from(e).sort((a, u) => a - u);
  }
  const o = /tuan\s*:?\s*(\d{1,2})\s*(?:->|=>|-|–|den|to)\s*(\d{1,2})/gi;
  let i;
  for (; (i = o.exec(n)) !== null; ) {
    const c = Number(i[1]), a = Number(i[2]);
    if (c >= 1 && a >= c && a <= 52)
      for (let u = c; u <= a; u++) e.add(u);
  }
  if (e.size === 0) {
    const c = n.match(/tuan\s*:?\s*(\d{1,2}(?:\s*,\s*\d{1,2})+)/i);
    if (c)
      for (const a of c[1].split(",")) {
        const u = Number(a.trim());
        u >= 1 && u <= 52 && e.add(u);
      }
  }
  return Array.from(e).sort((c, a) => c - a);
}
function Lt(t) {
  const n = t.match(
    /\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?\s*(?:->|-|–|đến|den|to)\s*\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?/i
  );
  if (n) return n[0].trim();
  const e = t.match(/tu[aầ]n\s*:?\s*([^,;|\n]+)/i);
  if (e) return `Tuần ${e[1].trim()}`;
  const s = t.match(/(?:^|[\s,:;(])([0-9\-_]{8,25})(?=$|[\s,;)])/);
  return s && s[1].includes("-") ? `Tuần ${s[1]}` : "";
}
function P(t, n, e = ", ") {
  const s = t.split(e).map((i) => i.trim()).filter(Boolean), o = n.trim();
  return o && !s.some((i) => i.toLowerCase() === o.toLowerCase()) && s.push(o), s.join(e);
}
function Kt(t, n) {
  const e = [...t];
  for (const s of n)
    e.some((o) => o.startMs === s.startMs && o.endMs === s.endMs) || e.push(s);
  return e.sort((s, o) => s.startMs - o.startMs);
}
function It(t, n) {
  return Array.from(/* @__PURE__ */ new Set([...t, ...n])).sort((e, s) => e - s);
}
function qt(t) {
  const n = Rt(t || ""), e = /* @__PURE__ */ new Map(), s = [];
  for (const o of n) {
    const i = Pt(o), c = Ut(o);
    if (i !== null && c !== null) {
      const a = `${i}-${c.start}-${c.end}`, u = Et(o), l = Ht(o), r = Ot(o), h = Lt(o), d = Dt(o), f = xt(o), m = e.get(a);
      m ? (m.room = P(m.room, u), m.campus = P(m.campus, l), m.lecturer = P(m.lecturer, r), m.weeksText = P(m.weeksText, h, "; "), m.dateRanges = Kt(m.dateRanges, d), m.weekNumbers = It(m.weekNumbers, f), m.rawText.includes(o) || (m.rawText = `${m.rawText}
${o}`)) : e.set(a, {
        dayOfWeek: i,
        dayLabel: Ct[i] || `Thứ ${i}`,
        startPeriod: c.start,
        endPeriod: c.end,
        periodCount: c.end - c.start + 1,
        room: u,
        campus: l,
        lecturer: r,
        weeksText: h,
        dateRanges: d,
        weekNumbers: f,
        rawText: o
      });
    } else
      s.push(o);
  }
  return { sessions: Array.from(e.values()), unparsedLines: s };
}
function Gt(t, n) {
  for (const e of t)
    for (const s of n)
      if (e.startMs <= s.endMs && s.startMs <= e.endMs)
        return !0;
  return !1;
}
function Ft(t, n) {
  const e = new Set(n);
  return t.some((s) => e.has(s));
}
function Wt(t, n) {
  return t.dayOfWeek !== n.dayOfWeek || !(t.startPeriod <= n.endPeriod && n.startPeriod <= t.endPeriod) ? !1 : t.dateRanges.length > 0 && n.dateRanges.length > 0 ? Gt(t.dateRanges, n.dateRanges) : t.weekNumbers.length > 0 && n.weekNumbers.length > 0 ? Ft(t.weekNumbers, n.weekNumbers) : !0;
}
function Bt(t, n) {
  for (const e of t)
    for (const s of n)
      if (Wt(e, s)) return !0;
  return !1;
}
const zt = ["armed", "waiting_open", "running"], V = 9e4, st = 10 * 6e4, Vt = 25e3;
function y(t) {
  return zt.includes(t.status);
}
const ot = { drop: 0, swap: 1, add: 2 };
function Yt(t) {
  return [...t].sort((n, e) => ot[n.action] - ot[e.action]);
}
function U(t) {
  return String(t ?? "").trim().replace(/^0+(?=\d)/, "").toLowerCase();
}
function Y(t, n, e) {
  if (!t) return null;
  if (t.id_to_hoc) {
    const o = e.find((i) => i.id_to_hoc === t.id_to_hoc);
    if (o) return o;
  }
  const s = e.filter(
    (o) => o.ma_mon === n && U(o.nhom_to) === U(t.nhom_to)
  );
  if (s.length === 0) return null;
  if (t.to) {
    const o = s.find((i) => U(i.to) === U(t.to));
    if (o) return o;
  }
  return s[0];
}
function Jt(t, n) {
  var e;
  if ((e = t.previous) != null && e.id_to_hoc) {
    const s = n.find((o) => o.to_hoc.id_to_hoc === t.previous.id_to_hoc);
    if (s) return s;
  }
  return n.find((s) => s.to_hoc.ma_mon === t.ma_mon);
}
function at(t) {
  return { id_to_hoc: t.id_to_hoc, nhom_to: t.nhom_to, to: t.to || void 0 };
}
function lt(t, n) {
  if (!t.fallbackMode || t.fallbackMode === "none") return [];
  const e = [];
  for (const s of t.fallbacks || []) {
    const o = Y(s, t.ma_mon, n);
    o && !e.some((i) => i.id_to_hoc === o.id_to_hoc) && e.push(o);
  }
  return e;
}
const E = /* @__PURE__ */ new Map();
function rt(t) {
  const n = `${t.id_to_hoc}|${t.tkb || ""}`;
  let e = E.get(n);
  return e || (e = qt(t.tkb).sessions, E.size > 5e3 && E.clear(), E.set(n, e)), e;
}
function Xt(t, n, e, s) {
  const o = new Set(
    n.items.filter((a) => a.action === "drop" && a.status === "pending").map((a) => a.ma_mon)
  ), i = new Map(
    n.items.filter((a) => a.action !== "drop" && a.status === "pending" && a.key !== t.key).map((a) => [a.ma_mon, a])
  ), c = [];
  for (const a of s) {
    const u = a.to_hoc.ma_mon;
    u === t.ma_mon || o.has(u) || i.has(u) || c.push(a.to_hoc);
  }
  for (const [a, u] of i) {
    if (a === t.ma_mon) continue;
    const l = Y(u.target, a, e);
    l && c.push(l);
  }
  return c;
}
function Qt(t, n, e, s, o) {
  var d;
  const i = t.fallbackMode || "none";
  if (i === "none") return [];
  const c = /* @__PURE__ */ new Set();
  o && c.add(o.id_to_hoc);
  const a = s.find((f) => f.to_hoc.ma_mon === t.ma_mon);
  a && c.add(a.to_hoc.id_to_hoc), (d = t.previous) != null && d.id_to_hoc && c.add(t.previous.id_to_hoc);
  const u = [];
  for (const f of lt(t, e))
    c.has(f.id_to_hoc) || (c.add(f.id_to_hoc), u.push(f));
  if (i !== "auto") return u;
  const r = Xt(t, n, e, s).flatMap(rt), h = e.filter(
    (f) => f.ma_mon === t.ma_mon && !c.has(f.id_to_hoc) && f.enable !== !1 && Number(f.sl_cl) > 0
  ).filter((f) => {
    const m = rt(f);
    return m.length === 0 ? !1 : !Bt(m, r);
  }).sort((f, m) => Number(m.sl_cl) - Number(f.sl_cl));
  return [...u, ...h];
}
function b(t, n, e, s) {
  t.log = [...t.log, { at: s, text: n, level: e }].slice(-80), t.lastMessage = n;
}
function Zt(t) {
  if (!t.items.every((s) => s.status !== "pending")) return t.status;
  const e = t.items.filter((s) => s.status === "success" || s.status === "skipped").length;
  return e === t.items.length ? "completed" : e === 0 ? "failed" : "partial";
}
async function jt(t, n) {
  var u;
  const e = { ...t, items: t.items.map((l) => ({ ...l })), log: [...t.log] }, s = n.now();
  e.lastCheckAt = s;
  let o;
  try {
    o = await n.loadState();
  } catch (l) {
    const r = l instanceof Error ? l.message : "Không tải được trạng thái cổng đăng ký";
    return b(e, `Lỗi khi kiểm tra cổng: ${r}`, "error", s), e.status === "armed" && (e.status = "waiting_open"), e;
  }
  if (!o.open)
    return e.status !== "waiting_open" ? b(
      e,
      `Cổng chưa mở${o.message ? ` (${o.message})` : ""} — tiếp tục chờ...`,
      "info",
      s
    ) : e.lastMessage = `Cổng chưa mở${o.message ? ` (${o.message})` : ""} — đang chờ...`, e.status = "waiting_open", e;
  e.status !== "running" && (e.status = "running", e.startedAt = e.startedAt ?? s, b(e, `Cổng đã mở (${o.sections.length} nhóm học phần). Bắt đầu thực hiện kế hoạch.`, "success", s));
  let i = [...o.registered];
  const c = Math.max(350, (o.rateLimitMinIntervalSec || 0) * 1e3 + 150);
  let a = !0;
  for (const l of Yt(e.items)) {
    if (l.status !== "pending") continue;
    const r = e.items.find((g) => g.key === l.key), h = n.now();
    if (r.action === "drop") {
      const g = Jt(r, i);
      if (g != null && g.to_hoc.ten_mon && r.ten_mon === r.ma_mon && (r.ten_mon = g.to_hoc.ten_mon), !g) {
        r.status = "skipped", r.message = "Môn này không còn trong kết quả đăng ký — bỏ qua.", r.doneAt = h, b(e, `${r.ten_mon}: ${r.message}`, "info", h);
        continue;
      }
      if (!g.enable_xoa) {
        r.status = "failed", r.message = g.dien_giai_enable_xoa || "Cổng không cho phép hủy môn này.", r.doneAt = h, b(e, `${r.ten_mon}: ${r.message}`, "error", h);
        continue;
      }
      a || await n.sleep(c), a = !1, r.attempts++;
      const k = await n.submit(g.to_hoc.id_to_hoc, !1);
      it(e, r, k, n.now()), k.success && (i = i.filter((K) => K.to_hoc.id_to_hoc !== g.to_hoc.id_to_hoc));
      continue;
    }
    const d = Y(r.target, r.ma_mon, o.sections), f = d || o.sections.find((g) => g.ma_mon === r.ma_mon);
    f != null && f.ten_mon && (!r.ten_mon || r.ten_mon === r.ma_mon) && (r.ten_mon = f.ten_mon), o.subjectNames[r.ma_mon] && r.ten_mon === r.ma_mon && (r.ten_mon = o.subjectNames[r.ma_mon]);
    const m = lt(r, o.sections), p = i.find((g) => g.to_hoc.ma_mon === r.ma_mon), w = d && (d.is_dk || (p == null ? void 0 : p.to_hoc.id_to_hoc) === d.id_to_hoc) && d || m.find((g) => (p == null ? void 0 : p.to_hoc.id_to_hoc) === g.id_to_hoc);
    if (w) {
      r.status = "skipped", r.message = `Đã có sẵn nhóm ${w.nhom_to} trong kết quả đăng ký.`, r.usedSection = { ...at(w), isFallback: w !== d }, r.doneAt = h, b(e, `${r.ten_mon}: ${r.message}`, "info", h);
      continue;
    }
    const M = [];
    d && M.push({ sec: d, isFallback: !1 });
    for (const g of Qt(r, e, o.sections, i, d))
      M.push({ sec: g, isFallback: !0 });
    const _ = [];
    d || _.push(`không thấy nhóm chính N${((u = r.target) == null ? void 0 : u.nhom_to) ?? "?"}`);
    let N = !1, A = null;
    for (const g of M) {
      if (Number(g.sec.sl_cl) <= 0) {
        _.push(`N${g.sec.nhom_to} hết chỗ (${g.sec.sl_dk}/${g.sec.sl_cp})`);
        continue;
      }
      a || await n.sleep(c), a = !1;
      const k = await n.submit(g.sec.id_to_hoc, !0);
      if (A = k, k.success) {
        N = !0, r.attempts++, r.usedSection = { ...at(g.sec), isFallback: g.isFallback }, it(
          e,
          r,
          g.isFallback ? {
            ...k,
            message: `Dùng nhóm dự phòng N${g.sec.nhom_to}${_.length ? ` (${_.join("; ")})` : ""} · ${k.message}`
          } : k,
          n.now()
        ), i = i.filter((K) => K.to_hoc.ma_mon !== r.ma_mon), i.push({
          id_kqdk: "local",
          ngay_dang_ky: (/* @__PURE__ */ new Date()).toISOString(),
          enable_xoa: !0,
          to_hoc: g.sec
        });
        break;
      }
      if (_.push(`N${g.sec.nhom_to}: ${k.message}`), k.requiresOtp) break;
    }
    if (N) continue;
    r.attempts++, r.message = `${_.join("; ") || "Không có nhóm phù hợp"} — sẽ thử lại.`;
    const pt = A && !A.success && !A.transient ? Math.min(e.maxAttemptsPerItem, 3) : e.maxAttemptsPerItem;
    A != null && A.requiresOtp || r.attempts >= pt ? (r.status = "failed", r.doneAt = h, r.message = `Thất bại sau ${r.attempts} lần: ${_.join("; ") || "không có nhóm phù hợp"}`, b(e, `${r.ten_mon}: ${r.message}`, "error", h)) : r.attempts === 1 && b(e, `${r.ten_mon}: ${r.message}`, "info", h);
  }
  if (e.status = Zt(e), !y(e)) {
    e.completedAt = n.now();
    const l = e.items.filter((d) => d.status === "success").length, r = e.items.filter((d) => d.status === "skipped").length, h = e.items.filter((d) => d.status === "failed").length;
    b(
      e,
      `Hoàn tất: ${l} thành công, ${r} bỏ qua, ${h} thất bại.`,
      h > 0 ? "error" : "success",
      e.completedAt
    );
  }
  return e;
}
function it(t, n, e, s) {
  const o = n.action === "drop" ? "Hủy" : n.action === "swap" ? "Đổi nhóm" : "Đăng ký";
  if (e.success) {
    n.status = "success", n.doneAt = s, n.message = e.prerequisiteWarning ? `${e.message} · ${e.prerequisiteWarning}` : e.message, b(t, `${o} ${n.ten_mon} (${n.ma_mon}${n.usedSection || n.target ? ` - N${(n.usedSection || n.target).nhom_to}` : ""}): ${n.message}`, "success", s);
    return;
  }
  n.message = e.message;
  const i = e.transient ? t.maxAttemptsPerItem : Math.min(t.maxAttemptsPerItem, 3);
  e.requiresOtp || n.attempts >= i ? (n.status = "failed", n.doneAt = s, b(t, `${o} ${n.ten_mon} thất bại: ${e.message}`, "error", s)) : b(t, `${o} ${n.ten_mon} chưa được (${e.message}) — sẽ thử lại.`, "info", s);
}
function te(t, n) {
  return n > t.openAt + t.waitWindowMin * 6e4;
}
function ee(t, n) {
  const e = { ...t, items: t.items.map((o) => ({ ...o })), log: [...t.log] };
  for (const o of e.items)
    o.status === "pending" && (o.status = "failed", o.doneAt = n, o.message = o.message || "Hết thời gian chờ cổng mở.");
  const s = e.items.some((o) => o.status === "success");
  return e.status = e.status === "waiting_open" || e.status === "armed" ? "expired" : s ? "partial" : "failed", e.completedAt = n, b(e, `Hết thời gian chờ (${e.waitWindowMin} phút sau giờ hẹn).`, "error", n), e;
}
function ne(t, n, e = 0) {
  const s = n - t.openAt, o = s < 3 * 6e4 ? 2e3 : s < 15 * 6e4 ? 5e3 : 1e4, i = Math.floor(Math.random() * 600);
  return Math.max(o, e * 1e3 + 200) + i;
}
const G = "humg_dkhp_sched_plans_v1", J = "humg_dkhp_sched_cred_v1_";
function C() {
  var t;
  return typeof chrome < "u" && !!((t = chrome.storage) != null && t.local);
}
async function v() {
  return C() ? (await chrome.storage.local.get([G]))[G] || [] : [];
}
async function se(t) {
  C() && await chrome.storage.local.set({ [G]: t });
}
let ct = Promise.resolve();
function X(t) {
  const n = ct.then(async () => {
    const e = await v(), { plans: s, result: o } = t(e);
    return await se(s), o;
  });
  return ct = n.catch(() => {
  }), n;
}
function S(t, n) {
  return X((e) => {
    const s = e.findIndex((c) => c.id === t);
    if (s < 0) return { plans: e, result: null };
    const o = n(e[s]), i = [...e];
    return i[s] = o, { plans: i, result: o };
  });
}
async function ft(t) {
  if (!C()) return null;
  const n = J + t;
  return (await chrome.storage.local.get([n]))[n] || null;
}
async function Q(t, n) {
  C() && await chrome.storage.local.set({ [J + t]: n });
}
async function oe(t) {
  C() && await chrome.storage.local.remove(J + t);
}
const F = "humg_bridge_session_v1", L = "https://daotaodaihoc.humg.edu.vn/*";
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
    const n = await chrome.tabs.query({ url: L });
    for (const e of n)
      if (e.id !== void 0)
        try {
          const s = await chrome.tabs.sendMessage(e.id, {
            type: "HUMG_GET_SESSION"
          });
          if ((t = s == null ? void 0 : s.snapshot) != null && t.currentUserRaw)
            return await W(s.snapshot), s.snapshot;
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
async function re() {
  const t = await chrome.tabs.query({ url: L });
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
  return (t == null ? void 0 : t.type) === "HUMG_SYNC_SESSION" && t.snapshot ? (W(t.snapshot).then(() => ue(t.snapshot)).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_ARM" && t.plan && t.credentials ? (ie(t.plan, t.credentials).then(() => e({ ok: !0 })).catch((s) => e({ ok: !1, error: String((s == null ? void 0 : s.message) || s) })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_CANCEL" && t.id ? (gt(String(t.id)).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_REMOVE" && t.id ? (ce(String(t.id)).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_SCHED_RUN_NOW" && t.id ? (S(String(t.id), (s) => ({ ...s, openAt: Math.min(s.openAt, Date.now()) })).then(() => R()).catch(() => {
  }), e({ ok: !0 }), !0) : (t == null ? void 0 : t.type) === "HUMG_REQUEST_SESSION" ? (dt().then((s) => e({ snapshot: s })).catch(() => e({ snapshot: null })), !0) : (t == null ? void 0 : t.type) === "HUMG_UPDATE_TOKEN_IN_PORTAL" && t.currentUserRaw ? (chrome.tabs.query({ url: L }).then((s) => {
    for (const o of s)
      o.id !== void 0 && chrome.tabs.sendMessage(o.id, {
        type: "HUMG_SET_CURRENT_USER",
        currentUserRaw: t.currentUserRaw
      }).catch(() => {
      });
    e({ ok: !0 });
  }).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_OPEN_WORKSPACE" ? ((t.snapshot ? W(t.snapshot) : Promise.resolve()).then(() => Z()).then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : (t == null ? void 0 : t.type) === "HUMG_FOCUS_PORTAL" ? (re().then(() => e({ ok: !0 })).catch(() => e({ ok: !1 })), !0) : !1;
});
chrome.notifications.onClicked.addListener(() => {
  Z().catch(() => {
  });
});
const j = "humg-sched-wake-", x = "humg-sched-pre-", B = "humg-sched-heartbeat", O = /* @__PURE__ */ new Set();
function D(t, n) {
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
    await mt(Math.min(1e4, Math.max(0, e - Date.now()))), await S(n, (s) => ({ ...s, runnerHeartbeatAt: Date.now() })).catch(() => null);
}
async function T() {
  const n = (await v()).filter(y), e = Date.now();
  for (const s of n) {
    const o = Math.max(e + 1e3, s.openAt - V);
    await chrome.alarms.create(j + s.id, { when: o }), s.openAt - st > e && await chrome.alarms.create(x + s.id, { when: s.openAt - st });
  }
  n.length > 0 ? await chrome.alarms.create(B, { periodInMinutes: 1 }) : await chrome.alarms.clear(B);
}
async function tt() {
  const t = await v(), n = new Set(t.map((e) => e.scopeKey));
  for (const e of n)
    t.some((s) => s.scopeKey === e && y(s)) || await oe(e);
}
async function ie(t, n) {
  if (!t.authorizedAt) throw new Error("Kế hoạch chưa được xác nhận ủy quyền.");
  const e = ht(n);
  if (!e || e !== t.scopeKey)
    throw new Error("Phiên đăng nhập không khớp với mã sinh viên của kế hoạch.");
  await Q(t.scopeKey, { ...n, savedAt: Date.now() });
  const s = Date.now();
  await X((o) => {
    const i = o.map(
      (c) => c.scopeKey === t.scopeKey && y(c) && c.id !== t.id ? {
        ...c,
        status: "cancelled",
        completedAt: s,
        log: [...c.log, { at: s, text: "Đã thay bằng kế hoạch mới.", level: "info" }]
      } : c
    );
    return { plans: [t, ...i.filter((c) => c.id !== t.id)].slice(0, 20), result: null };
  }), await T(), t.openAt - V <= Date.now() && R();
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
  ), await chrome.alarms.clear(j + t), await chrome.alarms.clear(x + t), await tt(), await T();
}
async function ce(t) {
  const n = (await v()).find((e) => e.id === t);
  n && y(n) && await gt(t), await X((e) => ({ plans: e.filter((s) => s.id !== t), result: null })), await tt();
}
async function ue(t) {
  if (!(t != null && t.currentUserRaw)) return;
  const n = ht(t);
  if (!n || !(await v()).some((o) => o.scopeKey === n && y(o))) return;
  const s = await ft(n);
  (s == null ? void 0 : s.currentUserRaw) !== t.currentUserRaw && await Q(n, {
    currentUserRaw: t.currentUserRaw,
    currentUserInfoRaw: t.currentUserInfoRaw ?? (s == null ? void 0 : s.currentUserInfoRaw) ?? null,
    idpc: t.idpc ?? (s == null ? void 0 : s.idpc) ?? null,
    nganh: t.nganh ?? (s == null ? void 0 : s.nganh) ?? null,
    settingDangNhapRaw: t.settingDangNhapRaw ?? (s == null ? void 0 : s.settingDangNhapRaw) ?? null,
    savedAt: Date.now()
  });
}
function _t(t) {
  return Nt({
    getCredentials: () => ft(t),
    onCredentialsRefreshed: async (n) => {
      await Q(t, n);
      const e = await chrome.tabs.query({ url: L }).catch(() => []);
      for (const s of e)
        s.id !== void 0 && chrome.tabs.sendMessage(s.id, { type: "HUMG_SET_CURRENT_USER", currentUserRaw: n.currentUserRaw }).catch(() => {
        });
    }
  });
}
async function he(t) {
  const n = (await v()).find((s) => s.id === t);
  if (!n || !y(n)) return;
  const e = await _t(n.scopeKey).checkSession();
  await S(t, (s) => ({
    ...s,
    log: [
      ...s.log,
      {
        at: Date.now(),
        text: e.ok ? "Kiểm tra trước giờ mở: phiên đăng nhập hợp lệ." : `Kiểm tra trước giờ mở THẤT BẠI: ${e.message}`,
        level: e.ok ? "success" : "error"
      }
    ].slice(-80)
  })), e.ok || D(
    "HUMG ĐKHP: Cần đăng nhập lại trước giờ mở cổng!",
    `${e.message} Hãy mở daotaodaihoc.humg.edu.vn và đăng nhập — extension sẽ tự cập nhật phiên cho kế hoạch.`
  );
}
async function R() {
  const t = await v(), n = Date.now();
  for (const e of t)
    y(e) && (e.openAt - V > n || O.has(e.id) || e.runnerHeartbeatAt && n - e.runnerHeartbeatAt < Vt || le(e.id));
}
async function le(t) {
  if (!O.has(t)) {
    O.add(t);
    try {
      let n = await S(t, (c) => ({ ...c, runnerHeartbeatAt: Date.now() }));
      if (!n || !y(n)) return;
      if (!n.authorizedAt) {
        await S(t, (c) => ({ ...c, status: "failed", lastMessage: "Thiếu xác nhận ủy quyền." }));
        return;
      }
      const e = n.openAt - Date.now();
      e > 0 && await ut(e, t);
      const s = _t(n.scopeKey);
      let o = 0, i = !1;
      for (; ; ) {
        if (n = (await v()).find((l) => l.id === t) || null, !n || !y(n)) return;
        if (te(n, Date.now())) {
          const l = ee(n, Date.now());
          await S(t, (r) => y(r) ? { ...l, runnerHeartbeatAt: void 0 } : r), D("HUMG ĐKHP: Kế hoạch hẹn giờ đã hết thời gian chờ", l.lastMessage || "");
          return;
        }
        const c = await jt(n, {
          loadState: async () => {
            const l = await s.loadRegistrationState();
            return o = l.rateLimitMinIntervalSec, l;
          },
          submit: (l, r) => s.submit(l, r),
          sleep: mt,
          now: () => Date.now()
        }), a = await S(
          t,
          (l) => l.status === "cancelled" ? l : { ...c, runnerHeartbeatAt: Date.now() }
        );
        if (!a || !y(a)) {
          if (a && a.status !== "cancelled") {
            const l = a.items.filter((h) => h.status === "success").length, r = a.items.filter((h) => h.status === "failed").length;
            D(
              r === 0 ? "HUMG ĐKHP: Đã tự đăng ký theo kế hoạch!" : "HUMG ĐKHP: Kế hoạch hoàn tất có lỗi",
              `${l} thành công · ${r} thất bại. Mở tab ĐKHP Thông Minh để xem chi tiết.`
            );
          }
          return;
        }
        a.status === "running" && !i && (i = !0, D("HUMG ĐKHP: Cổng đã mở — đang tự đăng ký", a.label));
        const u = a.status === "running" ? Math.max(2500, o * 1e3 + 300) : ne(a, Date.now(), o);
        await ut(u, t);
      }
    } catch (n) {
      await S(t, (e) => ({
        ...e,
        runnerHeartbeatAt: void 0,
        log: [...e.log, { at: Date.now(), text: `Lỗi bộ chạy nền: ${String((n == null ? void 0 : n.message) || n)}`, level: "error" }].slice(-80)
      })).catch(() => null);
    } finally {
      O.delete(t), await tt().catch(() => {
      }), await T().catch(() => {
      });
    }
  }
}
chrome.alarms.onAlarm.addListener((t) => {
  if (t.name.startsWith(x)) {
    he(t.name.slice(x.length));
    return;
  }
  (t.name.startsWith(j) || t.name === B) && R();
});
chrome.runtime.onStartup.addListener(() => {
  T().then(R);
});
chrome.runtime.onInstalled.addListener(() => {
  T().then(R);
});
