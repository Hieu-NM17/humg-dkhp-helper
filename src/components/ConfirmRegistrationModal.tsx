import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { DraftDiffItem, ExecutionItemResult, WatcherMode } from '../types/dkmh';

export interface WatchConfirmDecision {
  item: DraftDiffItem;
  mode: WatcherMode;
  explicitlyAuthorized: boolean;
}

interface ConfirmRegistrationModalProps {
  diffs: DraftDiffItem[];
  totalCredits: number;
  minCredits: number;
  conflictCount: number;
  isDemo: boolean;
  isExecuting: boolean;
  results: ExecutionItemResult[] | null;
  onClose: () => void;
  onConfirmExecute: (params: {
    immediateItems: DraftDiffItem[];
    watchDecisions: WatchConfirmDecision[];
  }) => void;
}

export const ConfirmRegistrationModal: React.FC<ConfirmRegistrationModalProps> = ({
  diffs,
  totalCredits,
  minCredits,
  conflictCount,
  isDemo,
  isExecuting,
  results,
  onClose,
  onConfirmExecute,
}) => {
  const immediateDiffs = useMemo(() => diffs.filter((d) => !d.isOutOfSlot), [diffs]);
  const outOfSlotDiffs = useMemo(() => diffs.filter((d) => d.isOutOfSlot), [diffs]);

  const [checkedKeys, setCheckedKeys] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const d of diffs) init[d.subjectKey] = true;
    return init;
  });

  const [watchModes, setWatchModes] = useState<Record<string, WatcherMode>>(() => {
    const init: Record<string, WatcherMode> = {};
    for (const d of outOfSlotDiffs) init[d.subjectKey] = 'notify_confirm';
    return init;
  });

  const [autoConsents, setAutoConsents] = useState<Record<string, boolean>>({});
  const [finalConsentChecked, setFinalConsentChecked] = useState(false);

  const selectedImmediate = immediateDiffs.filter((d) => checkedKeys[d.subjectKey]);
  const selectedWatch = outOfSlotDiffs.filter((d) => checkedKeys[d.subjectKey]);

  const missingAutoConsent = selectedWatch.some(
    (d) => watchModes[d.subjectKey] === 'auto_authorized' && !autoConsents[d.subjectKey]
  );

  const nothingSelected = selectedImmediate.length === 0 && selectedWatch.length === 0;
  const canSubmit = !nothingSelected && !missingAutoConsent && finalConsentChecked && !isExecuting;

  const handleConfirm = () => {
    if (!canSubmit) return;
    onConfirmExecute({
      immediateItems: selectedImmediate,
      watchDecisions: selectedWatch.map((item) => ({
        item,
        mode: watchModes[item.subjectKey] || 'notify_confirm',
        explicitlyAuthorized:
          watchModes[item.subjectKey] === 'auto_authorized' && Boolean(autoConsents[item.subjectKey]),
      })),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bs-card shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bs-card-header px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-md bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                Xác nhận thay đổi học phần {isDemo ? '(Chế độ Demo)' : ''}
              </h2>
              <p className="text-xs bs-muted">
                Mọi thao tác đăng ký/đổi/hủy đều cần sự đồng ý rõ ràng của bạn trước khi thực thi.
              </p>
            </div>
          </div>
          {!isExecuting && (
            <button
              type="button"
              onClick={onClose}
              className="bs-btn p-1.5 bs-muted bs-row-hover cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto humg-scroll p-5 space-y-4">
          {results ? (
            <div className="space-y-3">
              <div className="text-sm font-bold">Kết quả thực thi:</div>
              {results.map((r, idx) => (
                <div
                  key={idx}
                  className={`p-3 text-xs flex items-start gap-2.5 ${
                    r.success ? 'bs-alert-success' : 'bs-alert-danger'
                  }`}
                >
                  {r.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--bs-success)' }} />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--bs-danger)' }} />
                  )}
                  <div className="space-y-1">
                    <div className="font-bold">
                      {r.item.ten_mon} ({r.item.ma_mon})
                      {r.item.targetSection ? ` — Nhóm ${r.item.targetSection.nhom_to}` : ''}
                    </div>
                    <div>{r.message}</div>
                    {r.prerequisiteWarning && (
                      <div className="font-medium" style={{ color: 'var(--bs-warning-text-emphasis)' }}>
                        Lưu ý tiên quyết: {r.prerequisiteWarning}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              {conflictCount > 0 && (
                <div className="bs-alert-warning p-3 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--bs-warning)' }} />
                  <span>
                    Thời khóa biểu dự kiến vẫn còn <strong>{conflictCount} cặp môn trùng tiết</strong>. Cổng đào tạo có thể từ chối các môn bị trùng lịch.
                  </span>
                </div>
              )}

              {minCredits > 0 && totalCredits < minCredits && (
                <div className="bs-alert-warning p-3 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--bs-warning)' }} />
                  <span>
                    Tổng tín chỉ dự kiến hiện là <strong>{totalCredits} TC</strong>, thấp hơn mức tối thiểu của học kỳ (<strong>{minCredits} TC</strong>).
                  </span>
                </div>
              )}

              {immediateDiffs.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider bs-muted">
                    1. Thao tác gửi ngay lên cổng đào tạo ({selectedImmediate.length}/{immediateDiffs.length})
                  </h3>
                  <div className="bs-card bs-divider overflow-hidden">
                    {immediateDiffs.map((d) => {
                      const checked = Boolean(checkedKeys[d.subjectKey]);
                      return (
                        <label
                          key={d.subjectKey}
                          className={`flex items-start gap-3 p-3 cursor-pointer transition ${
                            checked ? 'bs-surface' : 'bs-surface-tertiary opacity-60'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setCheckedKeys((prev) => ({ ...prev, [d.subjectKey]: e.target.checked }))
                            }
                            className="mt-1 w-4 h-4 accent-blue-600 rounded cursor-pointer"
                          />
                          <div className="flex-1 min-w-0 text-xs">
                            <div className="flex items-center gap-2 flex-wrap">
                              {d.type === 'add' && (
                                <span className="bs-badge-primary px-1.5 py-0.5 rounded font-bold text-[10px]">
                                  ĐĂNG KÝ MỚI
                                </span>
                              )}
                              {d.type === 'swap' && (
                                <span className="bs-badge-info px-1.5 py-0.5 rounded font-bold text-[10px]">
                                  ĐỔI NHÓM LỚP
                                </span>
                              )}
                              {d.type === 'drop' && (
                                <span className="bs-badge-danger px-1.5 py-0.5 rounded font-bold text-[10px] inline-flex items-center gap-0.5">
                                  <Trash2 className="w-2.5 h-2.5" />
                                  HỦY MÔN
                                </span>
                              )}
                              <span className="font-bold">
                                {d.ten_mon} ({d.ma_mon})
                              </span>
                              <span className="bs-muted">{d.so_tc} TC</span>
                            </div>

                            <div className="mt-1 bs-muted flex items-center gap-1.5 flex-wrap">
                              {d.type === 'swap' && d.previousSection && d.targetSection && (
                                <>
                                  <span>Nhóm {d.previousSection.nhom_to}</span>
                                  <ArrowRight className="w-3.5 h-3.5 opacity-60" />
                                  <span className="font-semibold" style={{ color: 'var(--bs-info-text-emphasis)' }}>
                                    Nhóm {d.targetSection.nhom_to} (còn {d.targetSection.sl_cl} chỗ)
                                  </span>
                                </>
                              )}
                              {d.type === 'add' && d.targetSection && (
                                <span>
                                  Nhóm <strong>{d.targetSection.nhom_to}</strong> · Còn{' '}
                                  <strong>{d.targetSection.sl_cl}/{d.targetSection.sl_cp}</strong> chỗ
                                </span>
                              )}
                              {d.type === 'drop' && d.previousSection && (
                                <span style={{ color: 'var(--bs-danger-text-emphasis)' }}>
                                  Sẽ hủy Nhóm {d.previousSection.nhom_to} đang đăng ký trên hệ thống.
                                </span>
                              )}
                            </div>

                            {d.warning && (
                              <div className="mt-1 text-[11px] font-medium" style={{ color: 'var(--bs-warning-text-emphasis)' }}>
                                ⚠ {d.warning}
                              </div>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {outOfSlotDiffs.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <BellRing className="w-4 h-4" style={{ color: 'var(--bs-danger)' }} />
                    <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--bs-danger-text-emphasis)' }}>
                      2. Học phần HẾT SLOT — Cấu hình theo dõi ({selectedWatch.length}/{outOfSlotDiffs.length})
                    </h3>
                  </div>

                  <div className="bs-alert-danger p-3 text-xs leading-relaxed">
                    <strong>Lưu ý quan trọng:</strong> Để giữ các khung thời gian đang báo đỏ này, trình duyệt cần{' '}
                    <strong>duy trì mở tab</strong> để công cụ kiểm tra slot định kỳ. Đối với học phần đang đổi giờ,{' '}
                    <strong>nhóm lớp cũ của bạn sẽ KHÔNG bị hủy</strong> cho tới khi lớp mới có chỗ trống.
                  </div>

                  <div className="space-y-2.5">
                    {outOfSlotDiffs.map((d) => {
                      const checked = Boolean(checkedKeys[d.subjectKey]);
                      const mode = watchModes[d.subjectKey] || 'notify_confirm';
                      const autoConsented = Boolean(autoConsents[d.subjectKey]);

                      return (
                        <div
                          key={d.subjectKey}
                          className={`bs-card p-3.5 transition ${
                            checked ? 'border-red-500/70' : 'opacity-60'
                          }`}
                        >
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setCheckedKeys((prev) => ({ ...prev, [d.subjectKey]: e.target.checked }))
                              }
                              className="mt-0.5 w-4 h-4 accent-red-600 cursor-pointer"
                            />
                            <div className="flex-1 text-xs">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded bg-red-600 text-white font-bold text-[10px]">
                                  {d.type === 'watch_swap' ? 'CANH ĐỔI LỚP' : 'CANH ĐĂNG KÝ'}
                                </span>
                                <span className="font-bold">
                                  {d.ten_mon} ({d.ma_mon}) — Nhóm {d.targetSection?.nhom_to}
                                </span>
                              </div>
                              {d.previousSection && (
                                <p className="text-[11px] mt-0.5 font-medium" style={{ color: 'var(--bs-success-text-emphasis)' }}>
                                  ✓ An toàn: Giữ nguyên Nhóm {d.previousSection.nhom_to} đang đăng ký cho tới khi Nhóm{' '}
                                  {d.targetSection?.nhom_to} có slot.
                                </p>
                              )}
                            </div>
                          </label>

                          {checked && (
                            <div className="mt-3 pl-6 space-y-2 text-xs">
                              <div className="text-[11px] font-semibold bs-muted">
                                Chọn cơ chế xử lý khi phát hiện có slot trống:
                              </div>

                              <label
                                className={`flex items-start gap-2 p-2.5 cursor-pointer transition ${
                                  mode === 'notify_confirm' ? 'bs-alert-success' : 'bs-card bs-surface-tertiary'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`watch-mode-${d.subjectKey}`}
                                  checked={mode === 'notify_confirm'}
                                  onChange={() =>
                                    setWatchModes((prev) => ({ ...prev, [d.subjectKey]: 'notify_confirm' }))
                                  }
                                  className="mt-0.5 accent-emerald-600"
                                />
                                <div>
                                  <div className="font-bold">
                                    Thông báo & Hỏi xác nhận ngay khi có slot (Mặc định · An toàn nhất)
                                  </div>
                                  <div className="text-[11px] opacity-85">
                                    Phát chuông + thông báo màn hình kèm nút &quot;Xác nhận đăng ký ngay&quot; để bạn tự bấm đồng ý.
                                  </div>
                                </div>
                              </label>

                              <div
                                className={`p-2.5 transition ${
                                  mode === 'auto_authorized' ? 'bs-alert-warning' : 'bs-card bs-surface-tertiary'
                                }`}
                              >
                                <label className="flex items-start gap-2 cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`watch-mode-${d.subjectKey}`}
                                    checked={mode === 'auto_authorized'}
                                    onChange={() =>
                                      setWatchModes((prev) => ({ ...prev, [d.subjectKey]: 'auto_authorized' }))
                                    }
                                    className="mt-0.5 accent-amber-600"
                                  />
                                  <div>
                                    <div className="font-bold">
                                      Ủy quyền trước — Tự động gửi đăng ký ngay khi có slot
                                    </div>
                                    <div className="text-[11px] opacity-85">
                                      Công cụ sẽ tự động gửi lệnh đăng ký lớp này ngay khi phát hiện còn chỗ trống.
                                    </div>
                                  </div>
                                </label>

                                {mode === 'auto_authorized' && (
                                  <label className="mt-2 ml-5 flex items-start gap-2 p-2 bs-card cursor-pointer text-[11px] font-medium">
                                    <input
                                      type="checkbox"
                                      checked={autoConsented}
                                      onChange={(e) =>
                                        setAutoConsents((prev) => ({
                                          ...prev,
                                          [d.subjectKey]: e.target.checked,
                                        }))
                                      }
                                      className="mt-0.5 accent-amber-600"
                                    />
                                    <span>
                                      Tôi đồng ý ủy quyền cho công cụ tự gửi lệnh đăng ký{' '}
                                      <strong>
                                        {d.ten_mon} (Nhóm {d.targetSection?.nhom_to})
                                      </strong>{' '}
                                      ngay khi phát hiện slot khả dụng.
                                    </span>
                                  </label>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {!nothingSelected && (
                <label className="bs-alert-primary flex items-start gap-2.5 p-3.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={finalConsentChecked}
                    onChange={(e) => setFinalConsentChecked(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-blue-600 cursor-pointer"
                  />
                  <span className="leading-relaxed">
                    Tôi đã kiểm tra kỹ danh sách học phần ở trên và <strong>đồng ý</strong> để công cụ thực hiện các thao tác đã chọn.
                  </span>
                </label>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="bs-surface-tertiary px-5 py-3.5 border-t bs-border flex items-center justify-between gap-3">
          {results ? (
            <button
              type="button"
              onClick={onClose}
              className="bs-btn-primary ml-auto px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              Đóng & Cập nhật TKB
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isExecuting}
                onClick={onClose}
                className="bs-btn-outline px-4 py-2 text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                Quay lại chỉnh sửa
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={handleConfirm}
                className="bs-btn-primary px-5 py-2 text-sm font-bold disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-2 shadow-sm cursor-pointer"
              >
                {isExecuting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang thực thi...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Đồng ý & Thực hiện
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
