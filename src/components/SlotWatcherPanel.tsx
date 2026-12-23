import React from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Layers,
  Pause,
  Play,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { TemplateWatchBundle, WatchedSlotItem } from '../types/dkmh';

interface SlotWatcherPanelProps {
  isOpen: boolean;
  watchedItems: WatchedSlotItem[];
  watchBundles: TemplateWatchBundle[];
  isPollingActive: boolean;
  pollIntervalSec: number;
  isDemo: boolean;
  onClose: () => void;
  onTogglePolling: () => void;
  onChangePollInterval: (sec: number) => void;
  onRemoveWatcher: (idToHoc: string) => void;
  onRemoveBundle: (bundleId: string) => void;
  onConfirmRegisterNow: (item: WatchedSlotItem) => void;
  onConfirmExecuteBundleNow: (bundle: TemplateWatchBundle) => void;
  onSimulateSlotOpen?: (idToHoc?: string) => void;
}

export const SlotWatcherPanel: React.FC<SlotWatcherPanelProps> = ({
  isOpen,
  watchedItems,
  watchBundles,
  isPollingActive,
  pollIntervalSec,
  isDemo,
  onClose,
  onTogglePolling,
  onChangePollInterval,
  onRemoveWatcher,
  onRemoveBundle,
  onConfirmRegisterNow,
  onConfirmExecuteBundleNow,
  onSimulateSlotOpen,
}) => {
  if (!isOpen) return null;

  return (
    <div className="bs-card fixed bottom-16 right-4 z-40 w-[420px] max-w-[calc(100vw-2rem)] shadow-2xl overflow-hidden flex flex-col max-h-[65vh]">
      <div className="bs-navbar px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BellRing className={`w-4 h-4 ${isPollingActive ? 'text-emerald-300 animate-pulse' : 'text-white/60'}`} />
          <div>
            <div className="text-xs font-bold">Theo dõi slot tự động (Option C)</div>
            <div className="text-[10px] text-white/75">
              {isPollingActive
                ? `Đang duy trì hoạt động · kiểm tra mỗi ~${pollIntervalSec}s`
                : 'Đang tạm dừng theo dõi'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="bs-navbar-btn p-1 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Controls */}
      <div className="bs-surface-tertiary px-4 py-2.5 border-b bs-border flex items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={onTogglePolling}
          className={`bs-btn px-2.5 py-1 font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
            isPollingActive ? 'bs-badge-warning' : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
        >
          {isPollingActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {isPollingActive ? 'Tạm dừng' : 'Tiếp tục canh'}
        </button>

        <div className="flex items-center gap-1.5 text-[11px] bs-muted">
          <Clock className="w-3.5 h-3.5" />
          <span>Chu kỳ:</span>
          <select
            value={pollIntervalSec}
            onChange={(e) => onChangePollInterval(Number(e.target.value))}
            className="bs-input px-1.5 py-0.5 text-xs"
          >
            <option value={8}>8 giây</option>
            <option value={12}>12 giây (Khuyên dùng)</option>
            <option value={20}>20 giây</option>
            <option value={30}>30 giây</option>
          </select>
        </div>
      </div>

      {/* Watched List */}
      <div className="flex-1 overflow-y-auto humg-scroll p-3 space-y-2.5">
        {watchedItems.length === 0 && watchBundles.length === 0 ? (
          <div className="text-center py-6 text-xs bs-muted">
            Chưa có học phần hết slot nào đang được theo dõi.
          </div>
        ) : (
          <>
            {/* Atomic Template Watch Bundles */}
            {watchBundles.map((bundle) => (
              <div
                key={bundle.id}
                className={`p-3 text-xs space-y-2 ${
                  bundle.status === 'ready_waiting_confirm'
                    ? 'bs-alert-success'
                    : bundle.status === 'completed'
                      ? 'bs-card bs-surface-tertiary'
                      : bundle.status === 'error'
                        ? 'bs-alert-danger'
                        : 'bs-card border-purple-500/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                      <span className="truncate">{bundle.label}</span>
                    </div>
                    <div className="text-[11px] bs-muted mt-0.5">
                      {bundle.mode === 'auto_authorized'
                        ? 'Ủy quyền tự đổi toàn bộ TKB mẫu (Chế độ A)'
                        : 'Hỏi xác nhận đổi toàn bộ TKB mẫu (Chế độ B)'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveBundle(bundle.id)}
                    title="Hủy gói canh TKB mẫu này"
                    className="bs-muted hover:text-red-500 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="text-[11px] space-y-1">
                  <div>
                    <span className="font-semibold">Đang canh ({bundle.waitingSections.length}):</span>{' '}
                    {bundle.waitingSections
                      .map((w) => `${w.ten_mon} N${w.nhom_to} (SL: ${w.lastSlCl ?? 0})`)
                      .join(', ')}
                  </div>
                  <div className="bs-muted">
                    <span className="font-semibold">Đổi kèm ({bundle.dependentSections.length}):</span>{' '}
                    {bundle.dependentSections.map((d) => `${d.ten_mon} N${d.nhom_to}`).join(', ')}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <span className="text-[11px] font-medium">
                    {bundle.status === 'watching' && (
                      <span style={{ color: 'var(--bs-danger)' }}>● Đang canh slot đồng bộ...</span>
                    )}
                    {bundle.status === 'ready_waiting_confirm' && (
                      <span className="font-bold" style={{ color: 'var(--bs-success-text-emphasis)' }}>
                        ★ ĐÃ CÓ SLOT — Sẵn sàng đổi toàn bộ TKB mẫu!
                      </span>
                    )}
                    {bundle.status === 'executing' && (
                      <span style={{ color: 'var(--bs-primary-text-emphasis)' }}>
                        Đang đổi toàn bộ TKB mẫu...
                      </span>
                    )}
                    {bundle.status === 'completed' && (
                      <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--bs-success-text-emphasis)' }}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã đổi toàn bộ sang TKB mẫu!
                      </span>
                    )}
                    {bundle.status === 'error' && (
                      <span style={{ color: 'var(--bs-danger-text-emphasis)' }}>
                        {bundle.lastMessage || 'Gặp lỗi khi đổi gói TKB'}
                      </span>
                    )}
                  </span>

                  {bundle.status === 'ready_waiting_confirm' && (
                    <button
                      type="button"
                      onClick={() => onConfirmExecuteBundleNow(bundle)}
                      className="bs-btn px-2.5 py-1 bg-emerald-600 text-white font-bold hover:bg-emerald-700 cursor-pointer shrink-0"
                    >
                      Đổi toàn bộ TKB ngay
                    </button>
                  )}

                  {isDemo && bundle.status === 'watching' && onSimulateSlotOpen && bundle.waitingSections[0] && (
                    <button
                      type="button"
                      onClick={() => onSimulateSlotOpen(bundle.waitingSections[0].id_to_hoc)}
                      className="bs-alert-purple bs-btn px-2 py-0.5 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 text-[10px]"
                    >
                      <Sparkles className="w-3 h-3" />
                      Giả lập có slot
                    </button>
                  )}
                </div>
              </div>
            ))}

            {/* Individual Watched Sections */}
            {watchedItems.map((item) => (
            <div
              key={item.id_to_hoc}
              className={`p-3 text-xs space-y-1.5 ${
                item.status === 'available_waiting_confirm'
                  ? 'bs-alert-success'
                  : item.status === 'registered'
                    ? 'bs-card bs-surface-tertiary'
                    : item.status === 'error'
                      ? 'bs-alert-danger'
                      : 'bs-card'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold truncate">
                    {item.ten_mon} ({item.ma_mon})
                  </div>
                  <div className="text-[11px] bs-muted">
                    Nhóm {item.nhom_to} ·{' '}
                    <span className="font-semibold">
                      {item.mode === 'auto_authorized'
                        ? 'Ủy quyền tự ĐK (Chế độ A)'
                        : 'Hỏi xác nhận khi có chỗ (Chế độ B)'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveWatcher(item.id_to_hoc)}
                  title="Dừng theo dõi lớp này"
                  className="bs-muted hover:text-red-500 p-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-medium">
                  {item.status === 'watching' && (
                    <span style={{ color: 'var(--bs-danger)' }}>
                      ● Đang canh (SL còn: {item.lastSlCl ?? 0})
                    </span>
                  )}
                  {item.status === 'available_waiting_confirm' && (
                    <span className="font-bold" style={{ color: 'var(--bs-success-text-emphasis)' }}>
                      ★ ĐÃ CÓ {item.lastSlCl} SLOT TRỐNG — Chờ bạn xác nhận!
                    </span>
                  )}
                  {item.status === 'registering' && (
                    <span className="font-semibold" style={{ color: 'var(--bs-primary-text-emphasis)' }}>
                      Đang gửi đăng ký...
                    </span>
                  )}
                  {item.status === 'registered' && (
                    <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--bs-success-text-emphasis)' }}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Đã đăng ký thành công!
                    </span>
                  )}
                  {item.status === 'error' && (
                    <span style={{ color: 'var(--bs-danger-text-emphasis)' }}>
                      {item.lastMessage || 'Gặp lỗi khi đăng ký'}
                    </span>
                  )}
                </span>

                {item.status === 'available_waiting_confirm' && (
                  <button
                    type="button"
                    onClick={() => onConfirmRegisterNow(item)}
                    className="bs-btn px-2.5 py-1 bg-emerald-600 text-white font-bold hover:bg-emerald-700 cursor-pointer shrink-0"
                  >
                    Xác nhận ĐK ngay
                  </button>
                )}

                {isDemo && item.status === 'watching' && onSimulateSlotOpen && (
                  <button
                    type="button"
                    onClick={() => onSimulateSlotOpen(item.id_to_hoc)}
                    className="bs-alert-purple bs-btn px-2 py-0.5 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 text-[10px]"
                  >
                    <Sparkles className="w-3 h-3" />
                    Giả lập có slot
                  </button>
                )}
              </div>
            </div>
          ))}
          </>
        )}
      </div>

      <div className="bs-surface-tertiary px-4 py-2 border-t bs-border text-[10.5px] bs-muted">
        Hãy giữ tab trình duyệt mở để tiến trình theo dõi tiếp tục hoạt động.
      </div>
    </div>
  );
};
