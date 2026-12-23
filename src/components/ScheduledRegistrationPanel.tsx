import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  CheckCircle2,
  CircleSlash,
  Clock,
  Loader2,
  Play,
  Plus,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  DkmhPortalData,
  DraftDiffItem,
  RawKqDkmh,
  ScheduledFallbackMode,
  ScheduledPlan,
  ScheduledPlanItem,
  ScheduledPlanStatus,
} from '../types/dkmh';
import {
  buildManualPlanItem,
  buildPlanItemsFromDiffs,
  findFallbackCandidates,
  isPlanActive,
  orderPlanItems,
  parseFallbackGroups,
  resolveSection,
  suggestOpenAt,
} from '../lib/scheduler';

export interface ArmPlanInput {
  openAt: number;
  waitWindowMin: number;
  maxAttemptsPerItem: number;
  items: ScheduledPlanItem[];
}

interface Props {
  isOpen: boolean;
  data: DkmhPortalData;
  diffs: DraftDiffItem[];
  plans: ScheduledPlan[];
  onClose: () => void;
  onArm: (input: ArmPlanInput) => Promise<string | null>;
  onCancel: (id: string) => void;
  onRemove: (id: string) => void;
  onRunNow: (id: string) => void;
}

const STATUS_LABEL: Record<ScheduledPlanStatus, { text: string; cls: string }> = {
  armed: { text: 'Đã hẹn giờ', cls: 'bs-badge-primary' },
  waiting_open: { text: 'Đang chờ cổng mở', cls: 'bs-badge-warning' },
  running: { text: 'Đang đăng ký', cls: 'bs-badge-info' },
  completed: { text: 'Hoàn tất', cls: 'bs-badge-success' },
  partial: { text: 'Hoàn tất một phần', cls: 'bs-badge-warning' },
  failed: { text: 'Thất bại', cls: 'bs-badge-danger' },
  expired: { text: 'Hết thời gian chờ', cls: 'bs-badge-danger' },
  cancelled: { text: 'Đã hủy', cls: 'bs-badge-neutral' },
};

const ACTION_LABEL: Record<ScheduledPlanItem['action'], string> = {
  add: 'Thêm',
  swap: 'Đổi nhóm',
  drop: 'Hủy',
};

function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(v: string): number {
  const ms = new Date(v).getTime();
  return Number.isFinite(ms) ? ms : NaN;
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return 'đã tới giờ';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${d > 0 ? `${d} ngày ` : ''}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function formatTime(ms?: number): string {
  if (!ms) return '';
  return new Date(ms).toLocaleString('vi-VN', { hour12: false });
}

function itemLabel(it: ScheduledPlanItem): string {
  const target = it.target ? ` → N${it.target.nhom_to}${it.target.to ? `/T${it.target.to}` : ''}` : '';
  const prev = it.previous ? ` (đang N${it.previous.nhom_to})` : '';
  return `${ACTION_LABEL[it.action]} ${it.ten_mon} · ${it.ma_mon}${it.action === 'drop' ? prev : `${prev}${target}`}`;
}

function fallbackSummary(it: ScheduledPlanItem): string {
  if (it.action === 'drop') return '';
  if (it.usedSection?.isFallback) return ` ⇒ đã dùng N${it.usedSection.nhom_to} (dự phòng)`;
  const list = (it.fallbacks || []).map((f) => f.nhom_to + (f.to ? `/${f.to}` : '')).join(', ');
  if (it.fallbackMode === 'auto') return ` · dự phòng: ${list ? `${list} rồi ` : ''}tự chọn`;
  if (it.fallbackMode === 'list' && list) return ` · dự phòng: ${list}`;
  return '';
}

interface FallbackCfg {
  mode: ScheduledFallbackMode;
  groups: string;
}

function applyFallbackCfg(
  it: ScheduledPlanItem,
  cfg: FallbackCfg | undefined,
  defaultMode: ScheduledFallbackMode
): ScheduledPlanItem {
  if (it.action === 'drop') return { ...it, fallbackMode: 'none', fallbacks: undefined };
  const mode = cfg?.mode ?? defaultMode;
  const fallbacks = parseFallbackGroups(cfg?.groups ?? '');
  if (mode === 'none' || (mode === 'list' && fallbacks.length === 0)) {
    return { ...it, fallbackMode: 'none', fallbacks: undefined };
  }
  return { ...it, fallbackMode: mode, fallbacks: fallbacks.length ? fallbacks : undefined };
}

export const ScheduledRegistrationPanel: React.FC<Props> = ({
  isOpen,
  data,
  diffs,
  plans,
  onClose,
  onArm,
  onCancel,
  onRemove,
  onRunNow,
}) => {
  const [now, setNow] = useState(Date.now());
  const [openAtInput, setOpenAtInput] = useState(() => toLocalInput(suggestOpenAt()));
  const [waitWindowMin, setWaitWindowMin] = useState(60);
  const [maxAttempts, setMaxAttempts] = useState(20);
  const [consent, setConsent] = useState(false);
  const [manualItems, setManualItems] = useState<ScheduledPlanItem[]>([]);
  const [manualMa, setManualMa] = useState('');
  const [manualNhom, setManualNhom] = useState('');
  const [manualTo, setManualTo] = useState('');
  const [arming, setArming] = useState(false);
  const [armError, setArmError] = useState<string | null>(null);
  const [expandedLog, setExpandedLog] = useState<string | null>(null);
  const [defaultFallback, setDefaultFallback] = useState<ScheduledFallbackMode>('auto');
  const [fallbackCfg, setFallbackCfg] = useState<Record<string, FallbackCfg>>({});

  useEffect(() => {
    if (!isOpen) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  const draftItems = useMemo(() => buildPlanItemsFromDiffs(diffs), [diffs]);
  const allItems = useMemo(() => {
    const draftKeys = new Set(draftItems.map((i) => i.subjectKey));
    return orderPlanItems(
      [...draftItems, ...manualItems.filter((m) => !draftKeys.has(m.subjectKey))].map((it) =>
        applyFallbackCfg(it, fallbackCfg[it.key], defaultFallback)
      )
    );
  }, [draftItems, manualItems, fallbackCfg, defaultFallback]);

  // Preview how many backup groups exist right now (final choice is made again at opening time)
  const fallbackPreview = useMemo(() => {
    const out: Record<string, number> = {};
    if (data.catalogSource === 'registered_only') return out;
    const registeredRaw: RawKqDkmh[] = data.registered.map((r) => ({
      id_kqdk: r.id_kqdk,
      ngay_dang_ky: r.ngay_dang_ky,
      enable_xoa: r.enable_xoa,
      to_hoc: r.section,
    }));
    const previewPlan = {
      id: 'preview',
      scopeKey: '',
      hocKy: '',
      label: '',
      createdAt: 0,
      openAt: 0,
      waitWindowMin: 0,
      maxAttemptsPerItem: 1,
      authorizedAt: 0,
      status: 'armed' as const,
      items: allItems,
      log: [],
    };
    for (const it of allItems) {
      if (it.action === 'drop' || !it.fallbackMode || it.fallbackMode === 'none') continue;
      const primary = resolveSection(it.target, it.ma_mon, data.sections);
      out[it.key] = findFallbackCandidates(it, previewPlan, data.sections, registeredRaw, primary).length;
    }
    return out;
  }, [allItems, data.sections, data.registered, data.catalogSource]);

  const openAt = fromLocalInput(openAtInput);
  const openAtInPast = Number.isFinite(openAt) && openAt <= now;

  if (!isOpen) return null;

  const handleAddManual = () => {
    if (!manualMa.trim() || !manualNhom.trim()) return;
    const item = buildManualPlanItem({
      ma_mon: manualMa,
      nhom_to: manualNhom,
      to: manualTo,
      ten_mon: data.sections.find((s) => s.ma_mon === manualMa.trim())?.ten_mon,
      registered: data.registered.map((r) => r.section),
    });
    setManualItems((prev) => [...prev.filter((p) => p.subjectKey !== item.subjectKey), item]);
    setManualMa('');
    setManualNhom('');
    setManualTo('');
  };

  const handleArm = async () => {
    setArmError(null);
    if (!Number.isFinite(openAt)) {
      setArmError('Thời điểm mở cổng không hợp lệ.');
      return;
    }
    if (allItems.length === 0) {
      setArmError('Chưa có thao tác nào: hãy chỉnh TKB nháp (thêm / đổi nhóm / hủy) hoặc thêm thủ công.');
      return;
    }
    if (!consent) {
      setArmError('Bạn cần tick xác nhận ủy quyền trước khi hẹn giờ.');
      return;
    }
    setArming(true);
    const err = await onArm({ openAt, waitWindowMin, maxAttemptsPerItem: maxAttempts, items: allItems });
    setArming(false);
    if (err) {
      setArmError(err);
    } else {
      setManualItems([]);
      setConsent(false);
    }
  };

  const sourceInfo =
    data.catalogSource === 'cache'
      ? `Danh sách lớp lấy từ bộ nhớ đệm lúc ${formatTime(data.catalogCachedAt)} (sĩ số có thể đã thay đổi).`
      : data.catalogSource === 'registered_only'
        ? 'Cổng đang đóng & chưa có bộ nhớ đệm: chỉ thấy các môn nhà trường đã đăng ký sẵn. Bạn vẫn có thể hẹn hủy môn, hoặc thêm thủ công mã môn + nhóm muốn đổi/thêm.'
        : data.trongThoiGianDangKy
          ? 'Cổng đang mở: danh sách lớp là dữ liệu trực tiếp.'
          : 'Danh sách lớp trực tiếp (cổng báo ngoài thời gian đăng ký).';

  return (
    <div className="bs-card fixed bottom-16 right-4 z-40 w-[520px] max-w-[calc(100vw-2rem)] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
      <div className="bs-navbar px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlarmClock className="w-4 h-4" />
          <div>
            <div className="text-xs font-bold">Hẹn giờ tự đăng ký khi cổng mở</div>
            <div className="text-[10px] text-white/75">
              {data.trongThoiGianDangKy ? 'Cổng ĐKHP đang MỞ' : 'Cổng ĐKHP đang ĐÓNG'} · {data.hocKyDangKy}
            </div>
          </div>
        </div>
        <button type="button" onClick={onClose} className="bs-navbar-btn p-1 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto humg-scroll p-3 space-y-3 text-xs">
        {data.isDemo && (
          <div className="bs-alert-warning p-2.5">
            Chế độ Demo không thể hẹn giờ thật. Hãy chuyển sang dữ liệu thật (đã đăng nhập HUMG).
          </div>
        )}

        <div className="bs-alert-primary p-2.5 leading-relaxed">{sourceInfo}</div>

        {/* New plan */}
        <div className="bs-card p-3 space-y-2.5">
          <div className="font-bold text-[13px]">Tạo kế hoạch mới</div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold bs-muted">Thao tác sẽ thực hiện ({allItems.length})</div>
              <label className="flex items-center gap-1 text-[11px] bs-muted">
                Mặc định dự phòng
                <select
                  value={defaultFallback}
                  onChange={(e) => setDefaultFallback(e.target.value as ScheduledFallbackMode)}
                  className="bs-input px-1 py-0.5 text-[11px]"
                >
                  <option value="auto">Tự chọn nhóm không trùng</option>
                  <option value="none">Không dùng</option>
                </select>
              </label>
            </div>
            {allItems.length === 0 ? (
              <div className="bs-muted italic">
                Chưa có. Chỉnh TKB Live (chọn nhóm khác / thêm môn / bấm xóa môn) — thay đổi nháp sẽ hiện ở đây.
              </div>
            ) : (
              <ul className="space-y-1">
                {allItems.map((it) => {
                  const isManual = manualItems.some((m) => m.key === it.key);
                  const cfg = fallbackCfg[it.key];
                  const mode = cfg?.mode ?? defaultFallback;
                  return (
                    <li key={it.key} className="bs-surface-tertiary px-2 py-1 rounded space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={
                            it.action === 'drop'
                              ? 'text-red-600 font-medium'
                              : it.action === 'swap'
                                ? 'text-sky-600 font-medium'
                                : 'text-emerald-600 font-medium'
                          }
                        >
                          {itemLabel(it)}
                          {isManual && <span className="bs-muted font-normal"> (thủ công)</span>}
                        </span>
                        {isManual && (
                          <button
                            type="button"
                            onClick={() => setManualItems((prev) => prev.filter((m) => m.key !== it.key))}
                            className="bs-muted hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {it.action !== 'drop' && (
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                          <span className="bs-muted">Dự phòng:</span>
                          <select
                            value={mode}
                            onChange={(e) =>
                              setFallbackCfg((prev) => ({
                                ...prev,
                                [it.key]: { mode: e.target.value as ScheduledFallbackMode, groups: prev[it.key]?.groups ?? '' },
                              }))
                            }
                            className="bs-input px-1 py-0.5 text-[11px]"
                          >
                            <option value="auto">Tự chọn nhóm không trùng</option>
                            <option value="list">Chỉ nhóm tôi nhập</option>
                            <option value="none">Không dùng</option>
                          </select>
                          {mode !== 'none' && (
                            <input
                              value={cfg?.groups ?? ''}
                              onChange={(e) =>
                                setFallbackCfg((prev) => ({
                                  ...prev,
                                  [it.key]: { mode, groups: e.target.value },
                                }))
                              }
                              placeholder={mode === 'auto' ? 'Nhóm ưu tiên (tuỳ chọn): 03, 05' : 'Nhóm dự phòng: 03, 05'}
                              className="bs-input px-1.5 py-0.5 text-[11px] flex-1 min-w-[120px]"
                            />
                          )}
                          {mode !== 'none' && (
                            <span className="bs-muted">
                              {data.catalogSource === 'registered_only'
                                ? 'sẽ tìm lúc cổng mở'
                                : fallbackPreview[it.key] !== undefined
                                  ? `hiện có ${fallbackPreview[it.key]} nhóm phù hợp`
                                  : ''}
                            </span>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="space-y-1">
            <div className="font-semibold bs-muted">Thêm thủ công (khi chưa thấy lớp trong danh sách)</div>
            <div className="flex items-center gap-1.5">
              <input
                value={manualMa}
                onChange={(e) => setManualMa(e.target.value)}
                placeholder="Mã môn (vd 7080122)"
                className="bs-input px-2 py-1 text-xs flex-1 min-w-0"
              />
              <input
                value={manualNhom}
                onChange={(e) => setManualNhom(e.target.value)}
                placeholder="Nhóm"
                className="bs-input px-2 py-1 text-xs w-16"
              />
              <input
                value={manualTo}
                onChange={(e) => setManualTo(e.target.value)}
                placeholder="Tổ"
                className="bs-input px-2 py-1 text-xs w-14"
              />
              <button
                type="button"
                onClick={handleAddManual}
                className="bs-btn-outline px-2 py-1 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm
              </button>
            </div>
            <div className="text-[10.5px] bs-muted">
              Môn đã có trong KQĐK → đổi sang nhóm này; môn chưa có → đăng ký mới. Nhóm được tra theo mã môn + số nhóm lúc cổng mở.
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="font-semibold bs-muted">Giờ mở cổng</span>
              <input
                type="datetime-local"
                value={openAtInput}
                onChange={(e) => setOpenAtInput(e.target.value)}
                className="bs-input px-2 py-1 text-xs w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold bs-muted">Chờ tối đa sau giờ hẹn</span>
              <select
                value={waitWindowMin}
                onChange={(e) => setWaitWindowMin(Number(e.target.value))}
                className="bs-input px-2 py-1 text-xs w-full"
              >
                <option value={15}>15 phút</option>
                <option value={30}>30 phút</option>
                <option value={60}>60 phút</option>
                <option value={120}>2 giờ</option>
                <option value={240}>4 giờ</option>
                <option value={960}>16 giờ (tới 22h00)</option>
              </select>
            </label>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setOpenAtInput(toLocalInput(suggestOpenAt()))}
              className="bs-btn-outline px-2 py-0.5 text-[11px] cursor-pointer"
            >
              06:00 gần nhất
            </button>
            <button
              type="button"
              onClick={() => setOpenAtInput(toLocalInput(Date.now() + 60_000))}
              className="bs-btn-outline px-2 py-0.5 text-[11px] cursor-pointer"
            >
              1 phút nữa
            </button>
            <label className="flex items-center gap-1 ml-auto bs-muted">
              Thử lại mỗi môn
              <select
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(Number(e.target.value))}
                className="bs-input px-1 py-0.5 text-[11px]"
              >
                <option value={5}>5 lần</option>
                <option value={20}>20 lần</option>
                <option value={60}>60 lần</option>
              </select>
            </label>
          </div>
          {openAtInPast && (
            <div className="bs-alert-warning p-2">
              Giờ hẹn đã qua → kế hoạch sẽ chạy ngay sau khi lưu (nếu cổng đang mở).
            </div>
          )}

          <label className="flex items-start gap-2 bs-alert-danger p-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span className="leading-relaxed">
              <strong>Tôi ủy quyền</strong> extension tự gửi các thao tác trên lên cổng daotaodaihoc.humg.edu.vn
              vào giờ hẹn (kể cả <strong>hủy môn</strong> và đăng ký <strong>nhóm dự phòng</strong> khác nhóm đã chọn khi nhóm chính hết chỗ). Phiên đăng nhập sẽ được lưu cục bộ trên máy này cho tới khi
              kế hoạch kết thúc / bị hủy. Trình duyệt phải đang mở &amp; máy không ngủ tại giờ hẹn.
            </span>
          </label>

          {armError && <div className="bs-alert-danger p-2">{armError}</div>}

          <button
            type="button"
            disabled={arming || data.isDemo}
            onClick={handleArm}
            className="bs-btn-primary w-full px-3 py-2 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {arming ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlarmClock className="w-4 h-4" />}
            Lưu & hẹn giờ ({allItems.length} thao tác)
          </button>
        </div>

        {/* Existing plans */}
        <div className="space-y-2">
          <div className="font-bold text-[13px]">Kế hoạch ({plans.length})</div>
          {plans.length === 0 && <div className="bs-muted italic">Chưa có kế hoạch nào.</div>}
          {plans.map((p) => {
            const st = STATUS_LABEL[p.status];
            const active = isPlanActive(p);
            return (
              <div key={p.id} className="bs-card p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{p.label}</div>
                    <div className="text-[10.5px] bs-muted flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatTime(p.openAt)}
                      {active && p.status === 'armed' && <> · còn {formatCountdown(p.openAt - now)}</>}
                    </div>
                  </div>
                  <span className={`${st.cls} px-2 py-0.5 rounded-full font-semibold text-[10.5px] shrink-0`}>
                    {p.status === 'running' || p.status === 'waiting_open' ? (
                      <Loader2 className="w-3 h-3 inline animate-spin mr-1" />
                    ) : null}
                    {st.text}
                  </span>
                </div>
                <ul className="space-y-0.5">
                  {p.items.map((it) => (
                    <li key={it.key} className="flex items-start gap-1.5">
                      {it.status === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-px" />
                      ) : it.status === 'failed' ? (
                        <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-px" />
                      ) : it.status === 'skipped' ? (
                        <CircleSlash className="w-3.5 h-3.5 bs-muted shrink-0 mt-px" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 bs-muted shrink-0 mt-px" />
                      )}
                      <span>
                        {itemLabel(it)}
                        <span className="text-violet-600">{fallbackSummary(it)}</span>
                        {it.message && <span className="bs-muted"> — {it.message}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
                {p.lastMessage && <div className="text-[10.5px] bs-muted">↳ {p.lastMessage}</div>}
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <button
                    type="button"
                    onClick={() => setExpandedLog((v) => (v === p.id ? null : p.id))}
                    className="bs-btn-outline px-2 py-0.5 text-[11px] cursor-pointer"
                  >
                    Nhật ký ({p.log.length})
                  </button>
                  {active && (
                    <>
                      <button
                        type="button"
                        onClick={() => onRunNow(p.id)}
                        title="Bỏ qua giờ hẹn, kiểm tra cổng & chạy ngay"
                        className="bs-btn-outline px-2 py-0.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" /> Chạy ngay
                      </button>
                      <button
                        type="button"
                        onClick={() => onCancel(p.id)}
                        className="bs-btn-outline px-2 py-0.5 text-[11px] text-red-600 cursor-pointer"
                      >
                        Hủy kế hoạch
                      </button>
                    </>
                  )}
                  {!active && (
                    <button
                      type="button"
                      onClick={() => onRemove(p.id)}
                      className="bs-btn-outline px-2 py-0.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Xóa
                    </button>
                  )}
                </div>
                {expandedLog === p.id && (
                  <div className="bs-surface-tertiary rounded p-2 max-h-40 overflow-y-auto humg-scroll space-y-0.5 font-mono text-[10.5px]">
                    {p.log.length === 0 && <div className="bs-muted">Chưa có nhật ký.</div>}
                    {p.log.map((l, idx) => (
                      <div
                        key={idx}
                        className={
                          l.level === 'error' ? 'text-red-600' : l.level === 'success' ? 'text-emerald-600' : ''
                        }
                      >
                        [{new Date(l.at).toLocaleTimeString('vi-VN', { hour12: false })}] {l.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-start gap-1.5 text-[10.5px] bs-muted">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-px" />
          <span>
            10 phút trước giờ hẹn extension kiểm tra phiên đăng nhập và báo nếu cần đăng nhập lại. Từ giờ hẹn, extension
            dò cổng mỗi 2–10 giây tới khi cổng mở rồi thực hiện: Hủy → Đổi nhóm → Thêm mới. Nhóm dự phòng chỉ được thử khi
            nhóm chính hết chỗ / không tồn tại / bị cổng từ chối; nhóm tự chọn phải còn chỗ và không trùng TKB dự kiến.
          </span>
        </div>
      </div>
    </div>
  );
};
