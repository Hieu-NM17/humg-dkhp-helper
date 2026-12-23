import type {
  CourseSection,
  DieuKienLoc,
  DkmhPortalData,
  LookupItem,
  RawKqDkmh,
  RawToHoc,
  RegisteredCourse,
} from '../types/dkmh';
import { generateUaHeader } from './uaHeader';
import { executeDemoRegistration, getDemoPortalData, hydrateSection } from './mockData';

const HUMG_ORIGIN = 'https://daotaodaihoc.humg.edu.vn';

interface SessionCurrentUser {
  access_token?: string;
  refresh_token?: string;
  idpc?: string;
  userName?: string;
  name?: string;
}

export interface BridgedSessionSnapshot {
  currentUserRaw?: string | null;
  currentUserInfoRaw?: string | null;
  idpc?: string | null;
  settingDangNhapRaw?: string | null;
  nganh?: string | null;
  capturedAt: number;
}

let bridgedSnapshot: BridgedSessionSnapshot | null = null;

export function isOnHumgPortal(): boolean {
  return typeof window !== 'undefined' && window.location.hostname.includes('humg.edu.vn');
}

export function isExtensionWorkspaceTab(): boolean {
  return typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:';
}

export function canConnectLivePortal(): boolean {
  return isOnHumgPortal() || isExtensionWorkspaceTab();
}

function getApiBase(): string {
  return isOnHumgPortal() ? '/api/' : `${HUMG_ORIGIN}/api/`;
}

export async function syncSessionFromPortalBridge(): Promise<boolean> {
  if (isOnHumgPortal()) {
    return Boolean(getSessionUser());
  }
  if (!isExtensionWorkspaceTab() || typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    return false;
  }
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'HUMG_REQUEST_SESSION',
    })) as { snapshot?: BridgedSessionSnapshot | null } | undefined;
    if (res?.snapshot?.currentUserRaw) {
      bridgedSnapshot = res.snapshot;
      return Boolean(getSessionUser());
    }
  } catch {
    // ignore bridge failure
  }
  return Boolean(getSessionUser());
}

function readRawItem(
  sessionKey: string,
  bridgeField: keyof Omit<BridgedSessionSnapshot, 'capturedAt'>
): string | null {
  if (isOnHumgPortal()) {
    return sessionStorage.getItem(sessionKey);
  }
  return bridgedSnapshot?.[bridgeField] ?? null;
}

export function getSessionUser(): SessionCurrentUser | null {
  try {
    const raw = readRawItem('CURRENT_USER', 'currentUserRaw');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionCurrentUser;
    return parsed?.access_token ? parsed : null;
  } catch {
    return null;
  }
}

export function getSessionUserInfo(): {
  userName?: string;
  name?: string;
  lop?: string;
  lop2?: string;
} | null {
  try {
    const rawInfo = readRawItem('CURRENT_USER_INFO', 'currentUserInfoRaw');
    const rawUser = readRawItem('CURRENT_USER', 'currentUserRaw');
    const info = rawInfo ? JSON.parse(rawInfo) : {};
    const user = rawUser ? JSON.parse(rawUser) : {};
    if (!user?.access_token && !info?.lop) return null;
    return {
      userName: user.userName || info.ma_sv,
      name: user.name || info.ten_day_du,
      lop: info.lop,
      lop2: info.lop2,
    };
  } catch {
    return null;
  }
}

export function getPortalRateLimit(): DkmhPortalData['rateLimit'] {
  try {
    const raw = readRawItem('SettingDangNhap', 'settingDangNhapRaw');
    if (!raw) return { enabled: false, minIntervalSec: 0, maxPerMinute: 0 };
    const list = JSON.parse(raw);
    const cfg = Array.isArray(list) ? list[0] : list;
    return {
      enabled: Boolean(cfg?.gioi_han_dkmh_bat),
      minIntervalSec: Number(cfg?.gioi_han_dkmh_khoang_cach_giay) || 0,
      maxPerMinute: Number(cfg?.gioi_han_dkmh_toi_da_moi_phut) || 0,
    };
  } catch {
    return { enabled: false, minIntervalSec: 0, maxPerMinute: 0 };
  }
}

async function tryRefreshToken(): Promise<string | null> {
  const user = getSessionUser();
  if (!user?.refresh_token) return null;
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: user.refresh_token,
  });
  const url = `${getApiBase()}auth/login`;
  const idpc = readRawItem('idpc', 'idpc') ?? user.idpc ?? '0';
  const headers: Record<string, string> = {
    'Content-Type': 'application/x-www-form-urlencoded',
    idpc,
  };
  const ua = generateUaHeader(url);
  if (ua) headers.ua = ua;

  const res = await fetch(url, { method: 'POST', headers, body: body.toString() });
  if (!res.ok) return null;
  const data = await res.json();
  if (data?.access_token) {
    const merged = { ...user, ...data };
    const mergedRaw = JSON.stringify(merged);
    if (isOnHumgPortal()) {
      sessionStorage.setItem('CURRENT_USER', mergedRaw);
    } else {
      bridgedSnapshot = {
        ...(bridgedSnapshot || { capturedAt: Date.now() }),
        currentUserRaw: mergedRaw,
        capturedAt: Date.now(),
      };
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime
          .sendMessage({ type: 'HUMG_SYNC_SESSION', snapshot: bridgedSnapshot })
          .catch(() => {});
        chrome.runtime
          .sendMessage({ type: 'HUMG_UPDATE_TOKEN_IN_PORTAL', currentUserRaw: mergedRaw })
          .catch(() => {});
      }
    }
    return data.access_token as string;
  }
  return null;
}

export class HumgApiError extends Error {
  status: number;
  requiresOtp: boolean;
  constructor(message: string, status = 0, requiresOtp = false) {
    super(message);
    this.status = status;
    this.requiresOtp = requiresOtp;
  }
}

async function portalPost<T>(endpoint: string, body: unknown, retried = false): Promise<T> {
  let user = getSessionUser();
  if (!user?.access_token && isExtensionWorkspaceTab()) {
    await syncSessionFromPortalBridge();
    user = getSessionUser();
  }
  if (!user?.access_token) {
    throw new HumgApiError(
      'Chưa tìm thấy phiên đăng nhập HUMG. Hãy đăng nhập trên tab daotaodaihoc.humg.edu.vn rồi bấm "Tải lại".',
      401
    );
  }
  const url = `${getApiBase()}${endpoint}`;
  const idpc = readRawItem('idpc', 'idpc') ?? user.idpc ?? '0';
  const headers: Record<string, string> = {
    Authorization: `Bearer ${user.access_token}`,
    idpc,
    'Content-Type': typeof body === 'string' ? 'text/plain;charset=UTF-8' : 'application/json',
  };
  const ua = generateUaHeader(url);
  if (ua) headers.ua = ua;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

  if (res.status === 412) {
    throw new HumgApiError(
      'Cổng đào tạo yêu cầu xác thực OTP trước khi thực hiện đăng ký. Vui lòng hoàn tất OTP trên tab daotaodaihoc.humg.edu.vn rồi thử lại.',
      412,
      true
    );
  }

  let json: any = null;
  try {
    json = await res.json();
  } catch {
    // Non-JSON response
  }

  const errMsg = String(json?.message || res.statusText || '').trim().toLowerCase();
  if (!retried && (res.status === 401 || errMsg === 'expired' || errMsg === 'loggedoff')) {
    const newToken = await tryRefreshToken();
    if (newToken) {
      return portalPost<T>(endpoint, body, true);
    }
    throw new HumgApiError(
      'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại trên tab daotaodaihoc.humg.edu.vn rồi bấm "Tải lại".',
      401
    );
  }

  if (!res.ok) {
    throw new HumgApiError(json?.message || `Lỗi máy chủ (${res.status})`, res.status);
  }

  return json as T;
}

export async function fetchPortalDkmhData(forceDemo = false): Promise<DkmhPortalData> {
  if (forceDemo || !canConnectLivePortal()) {
    return getDemoPortalData();
  }

  // Pull freshest session from open HUMG tab when running in dedicated extension tab
  await syncSessionFromPortalBridge();
  if (!getSessionUser()) {
    throw new HumgApiError(
      'Chưa phát hiện phiên đăng nhập trên daotaodaihoc.humg.edu.vn. Vui lòng mở tab cổng đào tạo để đăng nhập, hoặc chuyển sang Chế độ Demo để xem trước.',
      401
    );
  }

  const [dieuKienRes, nhomToRes, kqRes] = await Promise.all([
    portalPost<DieuKienLoc[]>('dkmh/w-locdsdieukienloc', '').catch(() => [] as DieuKienLoc[]),
    portalPost<{
      code: number;
      message?: string;
      data?: {
        hoc_ky_dang_ky?: string;
        ghi_chu_dkmh?: string;
        trong_thoi_gian_dang_ky?: boolean;
        dien_giai_enable_chung?: string;
        ds_nhom_to?: RawToHoc[];
        ds_mon_hoc?: LookupItem[];
        ds_khoa?: LookupItem[];
        ds_lop?: LookupItem[];
      };
    }>('dkmh/w-locdsnhomto', {
      is_CVHT: false,
      additional: {
        paging: { limit: 99999, page: 1 },
        ordering: [{ name: '', order_type: '' }],
      },
    }),
    portalPost<{
      code: number;
      message?: string;
      data?: {
        so_tin_chi_min?: number;
        ds_kqdkmh?: RawKqDkmh[];
      };
    }>('dkmh/w-locdskqdkmhsinhvien', {
      is_CVHT: false,
      is_Clear: false,
    }),
  ]);

  if (nhomToRes?.code !== 200 || !nhomToRes.data) {
    throw new HumgApiError(
      nhomToRes?.message || 'Không thể tải danh sách học phần (có thể đang ngoài thời gian đăng ký).'
    );
  }

  const subjectNames: Record<string, string> = {};
  for (const m of nhomToRes.data.ds_mon_hoc || []) {
    subjectNames[m.ma] = m.ten;
  }

  const sections: CourseSection[] = (nhomToRes.data.ds_nhom_to || []).map((raw) =>
    hydrateSection(raw, subjectNames)
  );
  const sectionById = new Map(sections.map((s) => [s.id_to_hoc, s]));

  const rawKqList = (kqRes?.data?.ds_kqdkmh || []).filter(
    (item) => item.ngay_dang_ky && item.to_hoc?.id_to_hoc
  );

  const registered: RegisteredCourse[] = rawKqList.map((kq) => {
    const matched = sectionById.get(kq.to_hoc.id_to_hoc);
    const hydrated = matched ?? hydrateSection({ ...kq.to_hoc, is_dk: true }, subjectNames);
    return {
      id_kqdk: kq.id_kqdk,
      ngay_dang_ky: kq.ngay_dang_ky,
      enable_xoa: kq.enable_xoa,
      dien_giai_enable_xoa: kq.dien_giai_enable_xoa,
      section: hydrated,
    };
  });

  return {
    isDemo: false,
    hocKyDangKy: (nhomToRes.data.hoc_ky_dang_ky || 'ĐĂNG KÝ HỌC PHẦN HUMG').toUpperCase(),
    ghiChuDkmh: nhomToRes.data.ghi_chu_dkmh || nhomToRes.data.dien_giai_enable_chung || '',
    trongThoiGianDangKy: Boolean(nhomToRes.data.trong_thoi_gian_dang_ky),
    soTinChiMin: Number(kqRes?.data?.so_tin_chi_min) || 0,
    sections,
    registered,
    dieuKienLoc: Array.isArray(dieuKienRes) ? dieuKienRes : [],
    dsKhoa: nhomToRes.data.ds_khoa || [],
    dsLop: nhomToRes.data.ds_lop || [],
    userInfo: getSessionUserInfo(),
    rateLimit: getPortalRateLimit(),
    fetchedAt: Date.now(),
  };
}

export interface SubmitRegistrationResponse {
  success: boolean;
  message: string;
  needsChoiceConfirm?: boolean;
  prerequisiteWarning?: string;
  requiresOtp?: boolean;
}

/**
 * Sends an explicit registration or cancellation command to HUMG portal.
 * MUST ONLY be invoked after explicit user confirmation!
 */
export async function submitCourseRegistration(params: {
  id_to_hoc: string;
  is_checked: boolean;
  isDemo: boolean;
}): Promise<SubmitRegistrationResponse> {
  if (params.isDemo) {
    await new Promise((r) => setTimeout(r, 250));
    return executeDemoRegistration(params.id_to_hoc, params.is_checked);
  }

  const svNganh = Number(readRawItem('nganh', 'nganh') || 1);
  try {
    const res = await portalPost<{
      code: number;
      message?: string;
      data?: {
        is_thanh_cong?: boolean;
        is_choose?: boolean;
        thong_bao_loi?: string;
        thong_bao_tien_quyet?: string;
      };
    }>('dkmh/w-xulydkmhsinhvien', {
      filter: {
        id_to_hoc: params.id_to_hoc,
        is_checked: params.is_checked,
        sv_nganh: svNganh,
      },
    });

    if (res?.code !== 200 || !res.data) {
      return {
        success: false,
        message: res?.message || 'Yêu cầu đăng ký không thành công.',
      };
    }

    if (res.data.is_choose) {
      return {
        success: false,
        needsChoiceConfirm: true,
        message:
          res.message ||
          res.data.thong_bao_loi ||
          'Hệ thống trường yêu cầu xác nhận thêm trước khi lưu học phần này.',
      };
    }

    if (!res.data.is_thanh_cong) {
      return {
        success: false,
        message: res.data.thong_bao_loi || res.message || 'Không thể xử lý đăng ký học phần.',
      };
    }

    return {
      success: true,
      prerequisiteWarning: res.data.thong_bao_tien_quyet || undefined,
      message: res.data.thong_bao_loi || (params.is_checked ? 'Đăng ký thành công' : 'Đã hủy học phần'),
    };
  } catch (err) {
    if (err instanceof HumgApiError) {
      return {
        success: false,
        requiresOtp: err.requiresOtp,
        message: err.message,
      };
    }
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Lỗi kết nối mạng',
    };
  }
}

export function buildAnonymizedDiagnosticSample(sections: CourseSection[]): string {
  const sample = sections.slice(0, 6).map((s) => ({
    ma_mon: s.ma_mon,
    nhom_to: s.nhom_to,
    sl_cp: s.sl_cp,
    sl_cl: s.sl_cl,
    enable: s.enable,
    tkb: s.tkb,
    parsedSessions: s.sessions.length,
    unparsedLines: s.unparsedLines,
  }));
  return JSON.stringify(sample, null, 2);
}

export function focusOrOpenHumgPortal(): void {
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    chrome.runtime.sendMessage({ type: 'HUMG_FOCUS_PORTAL' }).catch(() => {});
  } else {
    window.open(`${HUMG_ORIGIN}/#/dangkymonhoc`, '_blank');
  }
}
