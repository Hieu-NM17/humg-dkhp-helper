import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  Loader2,
  PlusCircle,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CourseSection,
  DraftChoices,
  RegisteredCourse,
  TimetableTemplate,
  WatcherMode,
} from '../types/dkmh';
import {
  analyzeTemplateImport,
  buildShareableTemplate,
  parseTimetableTemplateInput,
} from '../lib/templateEngine';
import { buildAnonymizedDiagnosticSample } from '../lib/humgApi';

export type TemplateApplyAction =
  | {
      kind: 'apply_immediate';
      sectionsToRegister: CourseSection[];
    }
  | {
      kind: 'apply_partial_keep_full';
      sectionsToRegister: CourseSection[];
    }
  | {
      kind: 'apply_partial_and_watch_full';
      sectionsToRegister: CourseSection[];
      sectionsToWatch: Array<{
        subjectKey: string;
        targetSection: CourseSection;
        currentSection?: CourseSection;
      }>;
      watchMode: WatcherMode;
      explicitlyAuthorized: boolean;
    }
  | {
      kind: 'watch_atomic_bundle';
      waitingSections: Array<{
        subjectKey: string;
        targetSection: CourseSection;
        currentSection?: CourseSection;
      }>;
      dependentSections: CourseSection[];
      watchMode: WatcherMode;
      explicitlyAuthorized: boolean;
    };

export interface TemplateExecutionRow {
  label: string;
  success: boolean;
  message: string;
}

interface TemplateImportModalProps {
  allSections: CourseSection[];
  registered: RegisteredCourse[];
  draftChoices: DraftChoices;
  hocKyDangKy: string;
  isDemo: boolean;
  isExecuting: boolean;
  executionRows: TemplateExecutionRow[] | null;
  onClose: () => void;
  onExecuteAction: (action: TemplateApplyAction) => void;
}

export const TemplateImportModal: React.FC<TemplateImportModalProps> = ({
  allSections,
  registered,
  draftChoices,
  hocKyDangKy,
  isDemo,
  isExecuting,
  executionRows,
  onClose,
  onExecuteAction,
}) => {
  const [activeTab, setActiveTab] = useState<'export' | 'import'>('import');
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedDiag, setCopiedDiag] = useState(false);

  const [rawInput, setRawInput] = useState('');
  const [selectedExtraKeys, setSelectedExtraKeys] = useState<Record<string, boolean>>({});
  const [partialNoConflictChoice, setPartialNoConflictChoice] = useState<'keep_full' | 'watch_full'>('watch_full');
  const [watchMode, setWatchMode] = useState<WatcherMode>('notify_confirm');
  const [autoConsentChecked, setAutoConsentChecked] = useState(false);
  const [finalConsentChecked, setFinalConsentChecked] = useState(false);

  const currentTemplate = useMemo(
    () =>
      buildShareableTemplate({
        allSections,
        registered,
        draftChoices,
        hocKy: hocKyDangKy,
      }),
    [allSections, registered, draftChoices, hocKyDangKy]
  );

  const currentTemplateJson = useMemo(
    () => JSON.stringify(currentTemplate, null, 2),
    [currentTemplate]
  );

  const parsedResult = useMemo(() => {
    if (!rawInput.trim()) return null;
    return parseTimetableTemplateInput(rawInput);
  }, [rawInput]);

  // Reset extra-course checkboxes whenever a new template is pasted
  const templateFingerprint = parsedResult?.template
    ? parsedResult.template.items.map((i) => `${i.ma_mon}:${i.nhom_to}:${i.id_to_hoc || ''}`).join('|')
    : '';

  useEffect(() => {
    if (!parsedResult?.template) {
      setSelectedExtraKeys({});
      setFinalConsentChecked(false);
      setAutoConsentChecked(false);
      return;
    }
    const base = analyzeTemplateImport({
      template: parsedResult.template,
      allSections,
      registered,
      draftChoices,
      selectedExtraKeys: {},
    });
    const initExtras: Record<string, boolean> = {};
    for (const ex of base.extraItems) {
      initExtras[ex.subjectKey] = true; // default checked, user can uncheck any extra course
    }
    setSelectedExtraKeys(initExtras);
    setFinalConsentChecked(false);
    setAutoConsentChecked(false);
  }, [templateFingerprint]);

  const analysis = useMemo(() => {
    if (!parsedResult?.template) return null;
    return analyzeTemplateImport({
      template: parsedResult.template,
      allSections,
      registered,
      draftChoices,
      selectedExtraKeys,
    });
  }, [parsedResult?.template, allSections, registered, draftChoices, selectedExtraKeys]);

  const handleCopyShareTemplate = async () => {
    try {
      await navigator.clipboard.writeText(currentTemplateJson);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyDiag = async () => {
    try {
      await navigator.clipboard.writeText(buildAnonymizedDiagnosticSample(allSections));
      setCopiedDiag(true);
      setTimeout(() => setCopiedDiag(false), 2000);
    } catch {
      // ignore
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setRawInput(text);
    } catch {
      // Clipboard permission might be denied; user can Ctrl+V directly
    }
  };

  const needsWatcherChoice =
    analysis &&
    (analysis.scenario === 'partial_conflict_needs_bundle_watch' ||
      analysis.scenario === 'only_full_courses_to_watch' ||
      (analysis.scenario === 'partial_no_conflict_optional_watch' &&
        partialNoConflictChoice === 'watch_full'));

  const missingAutoConsent =
    Boolean(needsWatcherChoice) && watchMode === 'auto_authorized' && !autoConsentChecked;

  const canExecute =
    Boolean(analysis) &&
    analysis?.scenario !== 'identical' &&
    analysis?.scenario !== 'no_changes_selected' &&
    finalConsentChecked &&
    !missingAutoConsent &&
    !isExecuting;

  const handleConfirm = () => {
    if (!analysis || !canExecute) return;

    if (analysis.scenario === 'ready_all_available') {
      onExecuteAction({
        kind: 'apply_immediate',
        sectionsToRegister: analysis.selectedAvailableTargets,
      });
      return;
    }

    if (analysis.scenario === 'partial_conflict_needs_bundle_watch') {
      onExecuteAction({
        kind: 'watch_atomic_bundle',
        waitingSections: analysis.selectedFullTargets,
        dependentSections: analysis.selectedAvailableTargets,
        watchMode,
        explicitlyAuthorized: watchMode === 'auto_authorized' && autoConsentChecked,
      });
      return;
    }

    if (analysis.scenario === 'only_full_courses_to_watch') {
      onExecuteAction({
        kind: 'apply_partial_and_watch_full',
        sectionsToRegister: [],
        sectionsToWatch: analysis.selectedFullTargets,
        watchMode,
        explicitlyAuthorized: watchMode === 'auto_authorized' && autoConsentChecked,
      });
      return;
    }

    if (analysis.scenario === 'partial_no_conflict_optional_watch') {
      if (partialNoConflictChoice === 'keep_full') {
        onExecuteAction({
          kind: 'apply_partial_keep_full',
          sectionsToRegister: analysis.selectedAvailableTargets,
        });
      } else {
        onExecuteAction({
          kind: 'apply_partial_and_watch_full',
          sectionsToRegister: analysis.selectedAvailableTargets,
          sectionsToWatch: analysis.selectedFullTargets,
          watchMode,
          explicitlyAuthorized: watchMode === 'auto_authorized' && autoConsentChecked,
        });
      }
    }
  };

  const fillDemoSample = (kind: 'conflict_bundle' | 'no_conflict_partial') => {
    const sample: TimetableTemplate =
      kind === 'conflict_bundle'
        ? {
            // Cơ sở dữ liệu N01 (Thứ 2 1-3) -> N03 (HẾT SLOT, Thứ 3 7-9)
            // Mạng máy tính N01 (CÒN SLOT, Thứ 2 1-3) -> TRÙNG với CSDL N01 cũ nếu chưa đổi được CSDL!
            type: 'humg-tkb-template',
            version: 1,
            hocKy: hocKyDangKy,
            exportedAt: new Date().toISOString(),
            items: [
              { ma_mon: '7080101', ten_mon: 'Cơ sở dữ liệu', id_to_hoc: '708010103', nhom_to: '03' },
              { ma_mon: '7080205', ten_mon: 'Phát triển ứng dụng Web', id_to_hoc: '708020501', nhom_to: '01' },
              { ma_mon: '7080118', ten_mon: 'Mạng máy tính', id_to_hoc: '708011801', nhom_to: '01' },
            ],
          }
        : {
            // Phát triển Web N01 -> N02 (CÒN SLOT), Trí tuệ nhân tạo N01 (HẾT SLOT, không trùng ai)
            type: 'humg-tkb-template',
            version: 1,
            hocKy: hocKyDangKy,
            exportedAt: new Date().toISOString(),
            items: [
              { ma_mon: '7080101', ten_mon: 'Cơ sở dữ liệu', id_to_hoc: '708010101', nhom_to: '01' },
              { ma_mon: '7080205', ten_mon: 'Phát triển ứng dụng Web', id_to_hoc: '708020502', nhom_to: '02' },
              { ma_mon: '7080312', ten_mon: 'Trí tuệ nhân tạo', id_to_hoc: '708031201', nhom_to: '01' },
            ],
          };
    setRawInput(JSON.stringify(sample, null, 2));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bs-card shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bs-card-header px-5 py-3.5 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">Chia sẻ & Nhập mẫu Thời khóa biểu</h2>
            <p className="text-xs bs-muted">
              Sao chép mẫu TKB (ẩn thông tin cá nhân) hoặc nhập mẫu của bạn bè để đăng ký đồng bộ.
            </p>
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

        {/* Tabs */}
        {!executionRows && (
          <div className="bs-surface-tertiary px-5 pt-2.5 border-b bs-border flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className={`px-3.5 py-2 text-xs font-bold border-b-2 transition inline-flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'import'
                  ? 'border-blue-600 text-blue-500'
                  : 'border-transparent bs-muted hover:opacity-100'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Nhập mẫu & Đăng ký giống mẫu
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('export')}
              className={`px-3.5 py-2 text-xs font-bold border-b-2 transition inline-flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'export'
                  ? 'border-blue-600 text-blue-500'
                  : 'border-transparent bs-muted hover:opacity-100'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              Sao chép mẫu TKB hiện tại ({currentTemplate.items.length} môn)
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto humg-scroll p-5 space-y-4">
          {executionRows ? (
            <div className="space-y-2.5">
              <div className="text-sm font-bold">Kết quả xử lý mẫu TKB:</div>
              {executionRows.map((row, idx) => (
                <div
                  key={idx}
                  className={`p-3 text-xs flex items-start gap-2.5 ${
                    row.success ? 'bs-alert-success' : 'bs-alert-danger'
                  }`}
                >
                  {row.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--bs-success)' }} />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--bs-danger)' }} />
                  )}
                  <div>
                    <div className="font-bold">{row.label}</div>
                    <div>{row.message}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : activeTab === 'export' ? (
            <div className="space-y-3">
              <div className="bs-alert-primary p-3 text-xs leading-relaxed">
                Mẫu dưới đây chứa đúng danh sách <strong>{currentTemplate.items.length} học phần & nhóm lớp</strong> trên Thời khóa biểu hiện tại của bạn (đã loại bỏ hoàn toàn mã SV và thông tin cá nhân). Gửi đoạn mã này cho bạn bè dán vào tab <strong>Nhập mẫu</strong> để đăng ký giống hệt.
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleCopyShareTemplate}
                  className="bs-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedShare ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedShare ? 'Đã sao chép mẫu TKB!' : 'Sao chép mẫu TKB'}
                </button>

                <button
                  type="button"
                  onClick={handleCopyDiag}
                  className="bs-btn-outline px-3 py-1.5 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  title="Sao chép dữ liệu thô cột TKB (đã ẩn thông tin cá nhân) phục vụ gỡ lỗi hiển thị"
                >
                  {copiedDiag ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedDiag ? 'Đã copy mẫu chẩn đoán' : 'Copy dữ liệu chẩn đoán parser'}
                </button>
              </div>

              <textarea
                readOnly
                value={currentTemplateJson}
                rows={12}
                className="bs-input w-full p-3 font-mono text-[11px] leading-relaxed"
              />
            </div>
          ) : (
            <div className="space-y-4">
              {/* Paste Box */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-bold">Dán mẫu Thời khóa biểu (JSON):</label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={handlePasteFromClipboard}
                      className="bs-btn-outline px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      Dán từ Clipboard
                    </button>
                    {isDemo && (
                      <>
                        <button
                          type="button"
                          onClick={() => fillDemoSample('conflict_bundle')}
                          className="bs-badge-warning bs-btn px-2 py-1 text-[10.5px] font-semibold cursor-pointer"
                        >
                          Mẫu Demo: Trùng nếu đổi 1 phần
                        </button>
                        <button
                          type="button"
                          onClick={() => fillDemoSample('no_conflict_partial')}
                          className="bs-badge-info bs-btn px-2 py-1 text-[10.5px] font-semibold cursor-pointer"
                        >
                          Mẫu Demo: Hết slot không trùng
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <textarea
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  rows={5}
                  placeholder='{"type": "humg-tkb-template", "version": 1, "items": [...]}'
                  className="bs-input w-full p-2.5 font-mono text-[11px] leading-relaxed"
                />
                {parsedResult?.error && (
                  <div className="bs-alert-danger px-3 py-2 text-xs">{parsedResult.error}</div>
                )}
              </div>

              {/* Live Analysis Result */}
              {analysis && (
                <div className="space-y-3.5">
                  {/* Case: Identical Timetables */}
                  {analysis.scenario === 'identical' && (
                    <div className="bs-alert-success p-4 flex items-start gap-3 text-xs">
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--bs-success)' }} />
                      <div>
                        <div className="font-bold text-sm">Hai thời khóa biểu giống hệt nhau!</div>
                        <p className="mt-1 opacity-90">
                          Toàn bộ <strong>{analysis.unchangedItems.length} học phần</strong> và nhóm lớp hiện tại của bạn đã khớp 100% với mẫu vừa nhập — không cần thực hiện thay đổi nào.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Unmatched warning */}
                  {analysis.unmatchedItems.length > 0 && (
                    <div className="bs-alert-warning p-3 text-xs">
                      <strong>Không tìm thấy {analysis.unmatchedItems.length} học phần trong danh sách mở hiện tại:</strong>{' '}
                      {analysis.unmatchedItems.map((u) => `${u.ten_mon || u.ma_mon} (N${u.nhom_to})`).join(', ')}.
                    </div>
                  )}

                  {/* Unchanged summary */}
                  {!analysis.isIdentical && analysis.unchangedItems.length > 0 && (
                    <div className="text-xs bs-muted">
                      ✓ Đã khớp sẵn <strong>{analysis.unchangedItems.length} môn</strong> (giữ nguyên):{' '}
                      {analysis.unchangedItems.map((s) => `${s.ten_mon} (N${s.nhom_to})`).join(', ')}.
                    </div>
                  )}

                  {/* Swaps list */}
                  {analysis.swapItems.length > 0 && (
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-bold uppercase tracking-wider bs-muted">
                        Học phần cần đổi nhóm lớp theo mẫu ({analysis.swapItems.length})
                      </h3>
                      <div className="bs-card bs-divider overflow-hidden text-xs">
                        {analysis.swapItems.map((sw) => (
                          <div key={sw.subjectKey} className="p-2.5 flex items-center justify-between gap-2 flex-wrap">
                            <div>
                              <span className="font-bold">
                                {sw.targetSection.ten_mon} ({sw.targetSection.ma_mon})
                              </span>
                              <div className="bs-muted text-[11px] flex items-center gap-1.5 mt-0.5">
                                <span>Nhóm {sw.currentSection.nhom_to}</span>
                                <ArrowRight className="w-3 h-3" />
                                <span className="font-semibold" style={{ color: 'var(--bs-primary-text-emphasis)' }}>
                                  Nhóm {sw.targetSection.nhom_to}
                                </span>
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                                sw.isOutOfSlot ? 'bs-badge-danger' : 'bs-badge-success'
                              }`}
                            >
                              {sw.isOutOfSlot
                                ? `Hết slot (0/${sw.targetSection.sl_cp})`
                                : `Còn ${sw.targetSection.sl_cl}/${sw.targetSection.sl_cp}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Extra courses not in current schedule (Checkboxes!) */}
                  {analysis.extraItems.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--bs-primary-text-emphasis)' }}>
                          <PlusCircle className="w-3.5 h-3.5" />
                          Mẫu có thêm {analysis.extraItems.length} môn bạn chưa đăng ký — Tích chọn môn muốn đăng ký thêm:
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            const allChecked = analysis.extraItems.every((ex) => selectedExtraKeys[ex.subjectKey]);
                            const next: Record<string, boolean> = {};
                            for (const ex of analysis.extraItems) next[ex.subjectKey] = !allChecked;
                            setSelectedExtraKeys(next);
                          }}
                          className="text-[11px] font-semibold text-blue-500 hover:underline cursor-pointer"
                        >
                          {analysis.extraItems.every((ex) => selectedExtraKeys[ex.subjectKey])
                            ? 'Bỏ chọn tất cả'
                            : 'Chọn tất cả'}
                        </button>
                      </div>
                      <div className="bs-card bs-divider overflow-hidden text-xs">
                        {analysis.extraItems.map((ex) => {
                          const checked = Boolean(selectedExtraKeys[ex.subjectKey]);
                          return (
                            <label
                              key={ex.subjectKey}
                              className={`p-2.5 flex items-center justify-between gap-2 cursor-pointer transition ${
                                checked ? 'bs-surface' : 'bs-surface-tertiary opacity-65'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setSelectedExtraKeys((prev) => ({
                                      ...prev,
                                      [ex.subjectKey]: e.target.checked,
                                    }))
                                  }
                                  className="mt-0.5 w-4 h-4 accent-blue-600 cursor-pointer"
                                />
                                <div>
                                  <div className="font-bold">
                                    {ex.targetSection.ten_mon} ({ex.targetSection.ma_mon}) — Nhóm {ex.targetSection.nhom_to}
                                  </div>
                                  <div className="text-[11px] bs-muted">
                                    {ex.targetSection.so_tc_num} TC ·{' '}
                                    {ex.targetSection.sessions
                                      .map((s) => `${s.dayLabel} T${s.startPeriod}-${s.endPeriod}`)
                                      .join(', ') || 'Xem chi tiết TKB'}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded shrink-0 ${
                                  ex.isOutOfSlot ? 'bs-badge-danger' : 'bs-badge-success'
                                }`}
                              >
                                {ex.isOutOfSlot
                                  ? `Hết slot (0/${ex.targetSection.sl_cp})`
                                  : `Còn ${ex.targetSection.sl_cl}/${ex.targetSection.sl_cp}`}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Other untouched conflicts warning */}
                  {analysis.otherConflicts.length > 0 && (
                    <div className="bs-alert-warning p-3 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--bs-warning)' }} />
                      <div>
                        <strong>Lưu ý trùng với môn hiện có (ngoài mẫu):</strong>{' '}
                        {analysis.otherConflicts
                          .map((c) => `${c.target.ten_mon} (N${c.target.nhom_to}) trùng ${c.conflictWith.ten_mon} (N${c.conflictWith.nhom_to})`)
                          .join('; ')}
                      </div>
                    </div>
                  )}

                  {/* SCENARIO 1: Partial conflict because of out-of-slot course -> Atomic Deferred Bundle Watch! */}
                  {analysis.scenario === 'partial_conflict_needs_bundle_watch' && (
                    <div className="bs-alert-danger p-3.5 space-y-2.5 text-xs">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--bs-danger)' }} />
                        <div className="space-y-1">
                          <div className="font-bold text-sm">
                            Không thể đổi lẻ vì sẽ bị TRÙNG LỊCH với môn đang hết slot!
                          </div>
                          <ul className="list-disc pl-4 space-y-0.5">
                            {analysis.partialConflicts.map((c, idx) => (
                              <li key={idx}>
                                Nếu đăng ký/đổi <strong>{c.availableTarget.ten_mon} (N{c.availableTarget.nhom_to})</strong> trước khi đổi được{' '}
                                <strong>{c.blockingCourse.ten_mon}</strong> sang <strong>N{c.blockingFullSwapTarget?.nhom_to}</strong> (đang hết slot), sẽ bị trùng với lịch hiện tại của{' '}
                                <strong>{c.blockingCourse.ten_mon} (N{c.blockingCourse.nhom_to})</strong>.
                              </li>
                            ))}
                          </ul>
                          <p className="pt-1 font-medium">
                            → Giải pháp an toàn: <strong>Giữ nguyên TKB hiện tại</strong>, bật <strong>canh slot đồng bộ</strong> cho các môn hết slot; ngay khi môn canh có chỗ trở lại, hệ thống sẽ <strong>đổi toàn bộ sang TKB vừa nhập</strong> theo đúng thứ tự không bị trùng!
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SCENARIO 2: Out-of-slot exists, but available targets DO NOT conflict -> Ask User Choice! */}
                  {analysis.scenario === 'partial_no_conflict_optional_watch' && (
                    <div className="bs-card p-3.5 space-y-2.5 text-xs">
                      <div className="font-bold flex items-center gap-1.5" style={{ color: 'var(--bs-info-text-emphasis)' }}>
                        <BellRing className="w-4 h-4" />
                        Các môn còn slot ({analysis.selectedAvailableTargets.length}) KHÔNG bị trùng lịch với môn hết slot ({analysis.selectedFullTargets.length})
                      </div>
                      <p className="bs-muted">
                        Bạn muốn xử lý các môn đang hết slot như thế nào?
                      </p>
                      <div className="space-y-2">
                        <label
                          className={`flex items-start gap-2 p-2.5 cursor-pointer transition ${
                            partialNoConflictChoice === 'keep_full' ? 'bs-alert-primary' : 'bs-card bs-surface-tertiary'
                          }`}
                        >
                          <input
                            type="radio"
                            name="partial-choice"
                            checked={partialNoConflictChoice === 'keep_full'}
                            onChange={() => setPartialNoConflictChoice('keep_full')}
                            className="mt-0.5 accent-blue-600"
                          />
                          <div>
                            <div className="font-bold">
                              Áp dụng ngay {analysis.selectedAvailableTargets.length} môn còn slot &amp; Giữ nguyên môn hết slot
                            </div>
                            <div className="text-[11px] opacity-85">
                              Chỉ đăng ký/đổi các môn còn chỗ, không bật theo dõi canh slot cho môn hết chỗ.
                            </div>
                          </div>
                        </label>

                        <label
                          className={`flex items-start gap-2 p-2.5 cursor-pointer transition ${
                            partialNoConflictChoice === 'watch_full' ? 'bs-alert-success' : 'bs-card bs-surface-tertiary'
                          }`}
                        >
                          <input
                            type="radio"
                            name="partial-choice"
                            checked={partialNoConflictChoice === 'watch_full'}
                            onChange={() => setPartialNoConflictChoice('watch_full')}
                            className="mt-0.5 accent-emerald-600"
                          />
                          <div>
                            <div className="font-bold">
                              Áp dụng ngay {analysis.selectedAvailableTargets.length} môn còn slot &amp; Bật canh slot cho {analysis.selectedFullTargets.length} môn hết slot
                            </div>
                            <div className="text-[11px] opacity-85">
                              Đăng ký/đổi ngay các môn còn chỗ, đồng thời theo dõi các môn hết slot (giữ nguyên nhóm cũ nếu là đổi lớp).
                            </div>
                          </div>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Option C Watcher Mode Selector whenever watching is involved */}
                  {needsWatcherChoice && (
                    <div className="bs-card p-3.5 space-y-2 text-xs">
                      <div className="font-bold flex items-center gap-1.5">
                        <BellRing className="w-4 h-4 text-blue-500" />
                        Cơ chế canh slot (Phương án C):
                      </div>

                      <label
                        className={`flex items-start gap-2 p-2.5 cursor-pointer transition ${
                          watchMode === 'notify_confirm' ? 'bs-alert-success' : 'bs-card bs-surface-tertiary'
                        }`}
                      >
                        <input
                          type="radio"
                          name="tpl-watch-mode"
                          checked={watchMode === 'notify_confirm'}
                          onChange={() => setWatchMode('notify_confirm')}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <div>
                          <div className="font-bold">Thông báo &amp; Hỏi xác nhận 1-click ngay khi có slot (Mặc định)</div>
                          <div className="text-[11px] opacity-85">
                            Phát chuông + thông báo màn hình để bạn bấm xác nhận thực thi.
                          </div>
                        </div>
                      </label>

                      <div
                        className={`p-2.5 transition ${
                          watchMode === 'auto_authorized' ? 'bs-alert-warning' : 'bs-card bs-surface-tertiary'
                        }`}
                      >
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="tpl-watch-mode"
                            checked={watchMode === 'auto_authorized'}
                            onChange={() => setWatchMode('auto_authorized')}
                            className="mt-0.5 accent-amber-600"
                          />
                          <div>
                            <div className="font-bold">
                              Ủy quyền trước — Tự động{' '}
                              {analysis.scenario === 'partial_conflict_needs_bundle_watch'
                                ? 'đổi toàn bộ sang TKB vừa nhập'
                                : 'đăng ký môn canh'}{' '}
                              ngay khi có slot
                            </div>
                            <div className="text-[11px] opacity-85">
                              Cần giữ mở tab Extension để duy trì kiểm tra slot định kỳ.
                            </div>
                          </div>
                        </label>
                        {watchMode === 'auto_authorized' && (
                          <label className="mt-2 ml-5 flex items-start gap-2 p-2 bs-card cursor-pointer text-[11px] font-medium">
                            <input
                              type="checkbox"
                              checked={autoConsentChecked}
                              onChange={(e) => setAutoConsentChecked(e.target.checked)}
                              className="mt-0.5 accent-amber-600"
                            />
                            <span>
                              Tôi xác nhận ủy quyền cho công cụ tự động gửi lệnh đăng ký / đổi toàn bộ sang mẫu TKB này ngay khi các môn canh có slot trở lại.
                            </span>
                          </label>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Final Explicit User Consent */}
                  {analysis.scenario !== 'identical' && analysis.scenario !== 'no_changes_selected' && (
                    <label className="bs-alert-primary flex items-start gap-2.5 p-3 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={finalConsentChecked}
                        onChange={(e) => setFinalConsentChecked(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-blue-600 cursor-pointer"
                      />
                      <span>
                        Tôi đã kiểm tra danh sách học phần từ mẫu TKB và <strong>đồng ý</strong> thực hiện phương án đã chọn ở trên.
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bs-surface-tertiary px-5 py-3.5 border-t bs-border flex items-center justify-between gap-3">
          {executionRows ? (
            <button
              type="button"
              onClick={onClose}
              className="bs-btn-primary ml-auto px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              Đóng &amp; Xem TKB mới
            </button>
          ) : activeTab === 'export' ? (
            <button
              type="button"
              onClick={onClose}
              className="bs-btn-outline ml-auto px-4 py-2 text-sm font-medium cursor-pointer"
            >
              Đóng
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isExecuting}
                onClick={onClose}
                className="bs-btn-outline px-4 py-2 text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!canExecute}
                onClick={handleConfirm}
                className="bs-btn-primary px-5 py-2 text-sm font-bold disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-2 shadow-sm cursor-pointer"
              >
                {isExecuting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang xử lý...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    {analysis?.scenario === 'partial_conflict_needs_bundle_watch'
                      ? 'Bật canh slot & Đổi toàn bộ khi có chỗ'
                      : 'Đồng ý & Áp dụng mẫu TKB'}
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
