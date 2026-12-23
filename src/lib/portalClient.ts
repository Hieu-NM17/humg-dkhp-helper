/**
 * Environment-agnostic HUMG portal client.
 * Used by the background service worker (scheduled pre-registration) where there is
 * no `window` / `sessionStorage`: credentials are passed in explicitly.
 */
import type { RawKqDkmh, RawToHoc, ScheduledCredentials } from '../types/dkmh';
import { generateUaHeader } from './uaHeader';

export const HUMG_ORIGIN = 'https://daotaodaihoc.humg.edu.vn';

export interface SubmitResult {
  success: boolean;
  message: string;
  needsChoiceConfirm?: boolean;
  prerequisiteWarning?: string;
  requiresOtp?: boolean;
  /** HTTP / transport level failure - worth retrying */
  transient?: boolean;
}

export class PortalHttpError extends Error {
  status: number;
  requiresOtp: boolean;
  constructor(message: string, status = 0, requiresOtp = false) {
    super(message);
    this.status = status;
    this.requiresOtp = requiresOtp;
  }
}

/**
 * Interprets a `dkmh/w-xulydkmhsinhvien` response.
 *
 * Verified from the portal's own Angular code (chunk 7590, `XuluCheckDangky` / `XuluCheckDangky2`):
 * when `data.is_choose === true` the server has ALREADY saved the registration and only asks the
 * student whether to keep it ("Có" just re-renders the same response; "Không" sends a separate
 * cancel request). So `is_choose` + `is_thanh_cong` must be treated as success, not failure.
 */
export function interpretSubmitResponse(
  json: any,
  isChecked: boolean
): SubmitResult {
  if (!json || json.code !== 200 || !json.data) {
    return {
      success: false,
      message: json?.message || 'Yêu cầu đăng ký không thành công.',
    };
  }
  const d = json.data;
  if (d.is_choose) {
    if (d.is_thanh_cong) {
      return {
        success: true,
        needsChoiceConfirm: true,
        prerequisiteWarning: d.thong_bao_tien_quyet || undefined,
        message: `Cổng đã lưu kèm cảnh báo: ${json.message || d.thong_bao_loi || 'cần xác nhận thêm'}`,
      };
    }
    return {
      success: false,
      needsChoiceConfirm: true,
      message: json.message || d.thong_bao_loi || 'Hệ thống trường yêu cầu xác nhận thêm.',
    };
  }
  if (!d.is_thanh_cong) {
    return {
      success: false,
      message: d.thong_bao_loi || json.message || 'Không thể xử lý đăng ký học phần.',
    };
  }
  return {
    success: true,
    prerequisiteWarning: d.thong_bao_tien_quyet || undefined,
    message: d.thong_bao_loi || (isChecked ? 'Đăng ký thành công' : 'Đã hủy học phần'),
  };
}

export interface RegistrationState {
  /** `trong_thoi_gian_dang_ky` from w-locdsnhomto AND a non-empty section list */
  open: boolean;
  hocKy?: string;
  sections: RawToHoc[];
  subjectNames: Record<string, string>;
  registered: RawKqDkmh[];
  message?: string;
  rateLimitMinIntervalSec: number;
}

export interface PortalClientOptions {
  getCredentials: () => Promise<ScheduledCredentials | null>;
  onCredentialsRefreshed?: (creds: ScheduledCredentials) => Promise<void> | void;
  fetchImpl?: typeof fetch;
}

function parseJsonSafe(raw?: string | null): any {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getUserNameFromCredentials(creds: { currentUserRaw?: string | null } | null): string | null {
  const u = parseJsonSafe(creds?.currentUserRaw);
  return u?.userName ? String(u.userName) : null;
}

export function createPortalClient(opts: PortalClientOptions) {
  const doFetch = opts.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function refreshToken(creds: ScheduledCredentials): Promise<ScheduledCredentials | null> {
    const user = parseJsonSafe(creds.currentUserRaw);
    if (!user?.refresh_token) return null;
    const url = `${HUMG_ORIGIN}/api/auth/login`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/x-www-form-urlencoded',
      idpc: creds.idpc ?? user.idpc ?? '0',
    };
    const ua = generateUaHeader(url);
    if (ua) headers.ua = ua;
    const res = await doFetch(url, {
      method: 'POST',
      headers,
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: user.refresh_token }).toString(),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data?.access_token) return null;
    const next: ScheduledCredentials = {
      ...creds,
      currentUserRaw: JSON.stringify({ ...user, ...data }),
      savedAt: Date.now(),
    };
    await opts.onCredentialsRefreshed?.(next);
    return next;
  }

  async function post<T>(endpoint: string, body: unknown, retried = false): Promise<T> {
    const creds = await opts.getCredentials();
    const user = parseJsonSafe(creds?.currentUserRaw);
    if (!creds || !user?.access_token) {
      throw new PortalHttpError('Không có phiên đăng nhập HUMG đã lưu cho kế hoạch hẹn giờ.', 401);
    }
    const url = `${HUMG_ORIGIN}/api/${endpoint}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${user.access_token}`,
      idpc: creds.idpc ?? user.idpc ?? '0',
      'Content-Type': typeof body === 'string' ? 'text/plain;charset=UTF-8' : 'application/json',
    };
    const ua = generateUaHeader(url);
    if (ua) headers.ua = ua;

    const res = await doFetch(url, {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });

    if (res.status === 412) {
      throw new PortalHttpError('Cổng đào tạo yêu cầu xác thực OTP.', 412, true);
    }
    const json: any = await res.json().catch(() => null);
    const msg = String(json?.message || res.statusText || '').trim().toLowerCase();
    if (!retried && (res.status === 401 || msg === 'expired' || msg === 'loggedoff')) {
      const refreshed = await refreshToken(creds);
      if (refreshed) return post<T>(endpoint, body, true);
      throw new PortalHttpError(
        'Phiên đăng nhập HUMG đã hết hạn / bị đăng xuất. Hãy đăng nhập lại trên daotaodaihoc.humg.edu.vn.',
        401
      );
    }
    if (!res.ok) {
      throw new PortalHttpError(json?.message || `Lỗi máy chủ (${res.status})`, res.status);
    }
    return json as T;
  }

  async function loadRegistrationState(): Promise<RegistrationState> {
    const creds = await opts.getCredentials();
    let minInterval = 0;
    const setting = parseJsonSafe(creds?.settingDangNhapRaw);
    const cfg = Array.isArray(setting) ? setting[0] : setting;
    if (cfg?.gioi_han_dkmh_bat) minInterval = Number(cfg.gioi_han_dkmh_khoang_cach_giay) || 0;

    const [nt, kq] = await Promise.all([
      post<any>('dkmh/w-locdsnhomto', {
        is_CVHT: false,
        additional: { paging: { limit: 99999, page: 1 }, ordering: [{ name: '', order_type: '' }] },
      }).catch((err: unknown) => ({ __error: err })),
      post<any>('dkmh/w-locdskqdkmhsinhvien', { is_CVHT: false, is_Clear: false }).catch(() => null),
    ]);

    if ((nt as any)?.__error) {
      const err = (nt as any).__error;
      if (err instanceof PortalHttpError && (err.status === 401 || err.requiresOtp)) throw err;
    }

    const d = (nt as any)?.data || {};
    const sections: RawToHoc[] = Array.isArray(d.ds_nhom_to) ? d.ds_nhom_to : [];
    const subjectNames: Record<string, string> = {};
    for (const m of d.ds_mon_hoc || []) subjectNames[m.ma] = m.ten;
    const registered: RawKqDkmh[] = ((kq as any)?.data?.ds_kqdkmh || []).filter(
      (x: RawKqDkmh) => x?.ngay_dang_ky && x?.to_hoc?.id_to_hoc
    );

    return {
      open: Boolean(d.trong_thoi_gian_dang_ky) && sections.length > 0,
      hocKy: d.hoc_ky_dang_ky,
      sections,
      subjectNames,
      registered,
      message:
        (nt as any)?.__error instanceof Error
          ? (nt as any).__error.message
          : (nt as any)?.message || d.dien_giai_enable_chung || undefined,
      rateLimitMinIntervalSec: minInterval,
    };
  }

  async function submit(idToHoc: string, isChecked: boolean): Promise<SubmitResult> {
    const creds = await opts.getCredentials();
    const svNganh = Number(creds?.nganh || 1) || 1;
    try {
      const json = await post<any>('dkmh/w-xulydkmhsinhvien', {
        filter: { id_to_hoc: idToHoc, is_checked: isChecked, sv_nganh: svNganh },
      });
      return interpretSubmitResponse(json, isChecked);
    } catch (err) {
      if (err instanceof PortalHttpError) {
        return {
          success: false,
          requiresOtp: err.requiresOtp,
          transient: err.status === 0 || err.status >= 500 || err.status === 429,
          message: err.message,
        };
      }
      return {
        success: false,
        transient: true,
        message: err instanceof Error ? err.message : 'Lỗi kết nối mạng',
      };
    }
  }

  /** Cheap authenticated call used for the pre-flight session check */
  async function checkSession(): Promise<{ ok: boolean; message: string }> {
    try {
      const res = await post<any>('dkmh/w-locdskqdkmhsinhvien', { is_CVHT: false, is_Clear: false });
      return res?.code === 200
        ? { ok: true, message: 'Phiên đăng nhập hợp lệ.' }
        : { ok: false, message: res?.message || 'Không xác minh được phiên đăng nhập.' };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Lỗi kết nối' };
    }
  }

  return { post, loadRegistrationState, submit, checkSession };
}

export type PortalClient = ReturnType<typeof createPortalClient>;
