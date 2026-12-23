import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  AlertCircle,
  BellRing,
  Database,
  ExternalLink,
  FileCode2,
  FlaskConical,
  Loader2,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type {
  CourseSection,
  DkmhPortalData,
  DraftChoices,
  ExecutionItemResult,
  ScheduledPlan,
  SemesterHalfFilter,
  TemplateWatchBundle,
  WatchedSlotItem,
} from '../types/dkmh';
import { computeSemesterTimeline } from '../lib/tkbParser';
import {
  canConnectLivePortal,
  fetchPortalDkmhData,
  focusOrOpenHumgPortal,
  getSessionSnapshotForSchedule,
  submitCourseRegistration,
} from '../lib/humgApi';
import { isPlanActive } from '../lib/scheduler';
import { loadPlans, STORAGE_KEY_PLANS } from '../lib/scheduleStore';
import {
  ScheduledRegistrationPanel,
  type ArmPlanInput,
} from './ScheduledRegistrationPanel';
import { buildTimetableBlocks, computeDraftDiff, getSubjectKey } from '../lib/draftEngine';
import { resetDemoState, simulateDemoSlotOpen } from '../lib/mockData';
import {
  loadPersistedState,
  loadThemePreference,
  notifyDesktop,
  playAlertChime,
  saveDraftChoices,
  saveThemePreference,
  saveWatchBundles,
  saveWatchedItems,
  type BsColorMode,
} from '../lib/storage';
import { CourseSidebar } from './CourseSidebar';
import { LiveTimetable } from './LiveTimetable';
import {
  ConfirmRegistrationModal,
  type WatchConfirmDecision,
} from './ConfirmRegistrationModal';
import { SlotWatcherPanel } from './SlotWatcherPanel';
import {
  TemplateImportModal,
  type TemplateApplyAction,
  type TemplateExecutionRow,
} from './TemplateImportModal';

interface WorkspaceAppProps {
  onCloseOverlay?: () => void;
  defaultForceDemo?: boolean;
}

export const WorkspaceApp: React.FC<WorkspaceAppProps> = ({
  onCloseOverlay,
  defaultForceDemo = false,
}) => {
  const canUseLive = canConnectLivePortal();
  const [forceDemo, setForceDemo] = useState<boolean>(
    defaultForceDemo || !canUseLive
  );
  const [data, setData] = useState<DkmhPortalData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  const [draftChoices, setDraftChoices] = useState<DraftChoices>({});
  const [watchedItems, setWatchedItems] = useState<WatchedSlotItem[]>([]);
  const [watchBundles, setWatchBundles] = useState<TemplateWatchBundle[]>([]);
  const [focusedSubjectKey, setFocusedSubjectKey] = useState<string | null>(null);
  const [hoveredSection, setHoveredSection] = useState<CourseSection | null>(null);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResults, setExecutionResults] = useState<ExecutionItemResult[] | null>(null);

  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [isExecutingTemplate, setIsExecutingTemplate] = useState(false);
  const [templateExecRows, setTemplateExecRows] = useState<TemplateExecutionRow[] | null>(null);

  const [showWatcherPanel, setShowWatcherPanel] = useState(false);
  const [isPollingActive, setIsPollingActive] = useState(true);
  const [pollIntervalSec, setPollIntervalSec] = useState(12);
  const [toast, setToast] = useState<{ kind: 'info' | 'success' | 'error'; text: string } | null>(null);
  const [colorMode, setColorMode] = useState<BsColorMode>('light');
  const [semesterHalf, setSemesterHalf] = useState<SemesterHalfFilter>('all');
  const [showSchedulePanel, setShowSchedulePanel] = useState(false);
  const [allPlans, setAllPlans] = useState<ScheduledPlan[]>([]);

  // Scheduled plans live in chrome.storage.local and are written by the background worker
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    loadPlans().then(setAllPlans).catch(() => {});
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[STORAGE_KEY_PLANS]) {
        setAllPlans((changes[STORAGE_KEY_PLANS].newValue as ScheduledPlan[]) || []);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  useEffect(() => {
    loadThemePreference().then(setColorMode);
  }, []);

  const handleChangeColorMode = (nextMode: BsColorMode) => {
    setColorMode(nextMode);
    saveThemePreference(nextMode);
  };

  const scopeKey = useMemo(() => {
    if (forceDemo) return 'demo';
    return data?.userInfo?.userName || 'live';
  }, [forceDemo, data?.userInfo?.userName]);

  const showToast = useCallback((kind: 'info' | 'success' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadData = useCallback(
    async (demoFlag: boolean, silent = false) => {
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchPortalDkmhData(demoFlag);
        setData(res);
        // Automatically respect portal rate limits if enabled
        if (res.rateLimit.enabled && res.rateLimit.minIntervalSec > 0) {
          setPollIntervalSec((curr) => Math.max(curr, res.rateLimit.minIntervalSec + 2));
        }
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể tải dữ liệu học phần.';
        setErrorMsg(msg);
        return null;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    []
  );

  // Initial load + restore persisted draft & watchers
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await loadData(forceDemo);
      if (cancelled || !res) return;
      const key = forceDemo ? 'demo' : res.userInfo?.userName || 'live';
      const persisted = await loadPersistedState(key);
      if (!cancelled) {
        setDraftChoices(persisted.draftChoices);
        setWatchedItems(persisted.watchedItems);
        setWatchBundles(persisted.watchBundles);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [forceDemo, loadData]);

  // Persist draft choices, watchers & template bundles
  useEffect(() => {
    if (!data) return;
    saveDraftChoices(scopeKey, draftChoices);
  }, [scopeKey, draftChoices, data]);

  useEffect(() => {
    if (!data) return;
    saveWatchedItems(scopeKey, watchedItems);
  }, [scopeKey, watchedItems, data]);

  useEffect(() => {
    if (!data) return;
    saveWatchBundles(scopeKey, watchBundles);
  }, [scopeKey, watchBundles, data]);

  // Derived semester timeline, timetable blocks & diff
  const semesterTimeline = useMemo(
    () => computeSemesterTimeline(data?.sections || []),
    [data?.sections]
  );

  const timetableState = useMemo(() => {
    if (!data) {
      return {
        blocks: [],
        totalCredits: 0,
        conflictCount: 0,
        outOfSlotCount: 0,
        firstHalfOnlyCount: 0,
        secondHalfOnlyCount: 0,
      };
    }
    return buildTimetableBlocks({
      allSections: data.sections,
      registered: data.registered,
      draftChoices,
      focusedSubjectKey,
      hoveredSection,
      watchedItems,
      semesterHalf,
      timeline: semesterTimeline,
    });
  }, [data, draftChoices, focusedSubjectKey, hoveredSection, watchedItems, semesterHalf, semesterTimeline]);

  const diffs = useMemo(() => {
    if (!data) return [];
    return computeDraftDiff(data.sections, data.registered, draftChoices);
  }, [data, draftChoices]);

  const activeWatchersCount = useMemo(() => {
    const individual = watchedItems.filter(
      (w) =>
        w.status === 'watching' ||
        w.status === 'available_waiting_confirm' ||
        w.status === 'registering'
    ).length;
    const bundles = watchBundles.filter(
      (b) =>
        b.status === 'watching' ||
        b.status === 'ready_waiting_confirm' ||
        b.status === 'executing'
    ).length;
    return individual + bundles;
  }, [watchedItems, watchBundles]);

  const readyToConfirmWatchers = useMemo(
    () => watchedItems.filter((w) => w.status === 'available_waiting_confirm'),
    [watchedItems]
  );

  const readyToConfirmBundles = useMemo(
    () => watchBundles.filter((b) => b.status === 'ready_waiting_confirm'),
    [watchBundles]
  );

  // Handlers for interactive draft editing (NEVER calls server API!)
  const handleSelectSection = useCallback(
    (section: CourseSection) => {
      if (!data) return;
      const subjectKey = getSubjectKey(section);
      const existingReg = data.registered.find((r) => getSubjectKey(r.section) === subjectKey);
      setDraftChoices((prev) => {
        const next = { ...prev };
        if (existingReg && existingReg.section.id_to_hoc === section.id_to_hoc) {
          delete next[subjectKey];
        } else {
          next[subjectKey] = section.id_to_hoc;
        }
        return next;
      });
      setFocusedSubjectKey(subjectKey);

      if (section.sl_cl <= 0 && (!existingReg || existingReg.section.id_to_hoc !== section.id_to_hoc)) {
        showToast(
          'error',
          `${section.ten_mon} (N${section.nhom_to}) đã hết slot — đã báo đỏ trên TKB Live.`
        );
      }
    },
    [data, showToast]
  );

  const handleRemoveSubject = useCallback(
    (subjectKey: string) => {
      if (!data) return;
      const existingReg = data.registered.find((r) => getSubjectKey(r.section) === subjectKey);
      setDraftChoices((prev) => {
        const next = { ...prev };
        if (existingReg) {
          next[subjectKey] = null; // Mark for drop in draft
        } else {
          delete next[subjectKey]; // Simply remove previewed course
        }
        return next;
      });
    },
    [data]
  );

  const handleResetDraft = () => {
    setDraftChoices({});
    setFocusedSubjectKey(null);
    showToast('info', 'Đã hoàn tác toàn bộ bản nháp về trạng thái đang đăng ký.');
  };

  // Strict Consent Execution (ONLY called from ConfirmRegistrationModal!)
  const handleConfirmExecute = async ({
    immediateItems,
    watchDecisions,
  }: {
    immediateItems: typeof diffs;
    watchDecisions: WatchConfirmDecision[];
  }) => {
    if (!data) return;
    setIsExecuting(true);
    const results: ExecutionItemResult[] = [];

    for (const item of immediateItems) {
      let targetId = '';
      let isChecked = true;
      if (item.type === 'drop' && item.previousSection) {
        targetId = item.previousSection.id_to_hoc;
        isChecked = false;
      } else if (item.targetSection) {
        targetId = item.targetSection.id_to_hoc;
        isChecked = true;
      } else {
        continue;
      }

      const res = await submitCourseRegistration({
        id_to_hoc: targetId,
        is_checked: isChecked,
        isDemo: data.isDemo,
      });

      results.push({
        item,
        success: res.success,
        needsChoiceConfirm: res.needsChoiceConfirm,
        prerequisiteWarning: res.prerequisiteWarning,
        message: res.message,
      });

      if (res.success) {
        setDraftChoices((prev) => {
          const next = { ...prev };
          delete next[item.subjectKey];
          return next;
        });
      }
    }

    // Register out-of-slot watchers per Option C user decisions
    if (watchDecisions.length > 0) {
      const now = Date.now();
      setWatchedItems((prev) => {
        const map = new Map(prev.map((w) => [w.id_to_hoc, w]));
        for (const dec of watchDecisions) {
          const target = dec.item.targetSection;
          if (!target) continue;
          const mode = dec.mode === 'auto_authorized' && dec.explicitlyAuthorized
            ? 'auto_authorized'
            : 'notify_confirm';
          map.set(target.id_to_hoc, {
            id_to_hoc: target.id_to_hoc,
            subjectKey: dec.item.subjectKey,
            ma_mon: target.ma_mon,
            ten_mon: target.ten_mon,
            nhom_to: target.nhom_to,
            replacesIdToHoc: dec.item.previousSection?.id_to_hoc,
            mode,
            authorizedAt: mode === 'auto_authorized' ? now : undefined,
            status: 'watching',
            lastCheckedAt: now,
            lastSlCl: target.sl_cl,
          });
          results.push({
            item: dec.item,
            success: true,
            message:
              mode === 'auto_authorized'
                ? 'Đã bật theo dõi slot (Chế độ A: Đã ủy quyền tự động đăng ký khi có chỗ).'
                : 'Đã bật theo dõi slot (Chế độ B: Sẽ thông báo & hỏi xác nhận khi có chỗ).',
          });
        }
        return Array.from(map.values());
      });
      setIsPollingActive(true);
      setShowWatcherPanel(true);
    }

    setExecutionResults(results);
    setIsExecuting(false);
    await loadData(forceDemo, true);
  };

  // Explicit 1-click user confirmation when a Mode B watched slot opens up!
  const handleConfirmRegisterWatchedNow = useCallback(
    async (item: WatchedSlotItem) => {
      if (!data) return;
      setWatchedItems((prev) =>
        prev.map((w) => (w.id_to_hoc === item.id_to_hoc ? { ...w, status: 'registering' } : w))
      );
      const res = await submitCourseRegistration({
        id_to_hoc: item.id_to_hoc,
        is_checked: true,
        isDemo: data.isDemo,
      });
      setWatchedItems((prev) =>
        prev.map((w) =>
          w.id_to_hoc === item.id_to_hoc
            ? {
                ...w,
                status: res.success ? 'registered' : 'error',
                lastMessage: res.message,
              }
            : w
        )
      );
      if (res.success) {
        setDraftChoices((prev) => {
          const next = { ...prev };
          delete next[item.subjectKey];
          return next;
        });
        showToast('success', `Đăng ký thành công ${item.ten_mon} (N${item.nhom_to})!`);
        await loadData(forceDemo, true);
      } else {
        showToast('error', `Không thể đăng ký ${item.ten_mon}: ${res.message}`);
      }
    },
    [data, forceDemo, loadData, showToast]
  );

  // Execute an atomic deferred template bundle: waitingSections FIRST, then dependentSections!
  const executeTemplateBundle = useCallback(
    async (bundle: TemplateWatchBundle, isDemoFlag: boolean) => {
      setWatchBundles((prev) =>
        prev.map((b) => (b.id === bundle.id ? { ...b, status: 'executing' } : b))
      );

      // Phase 1: Register/swap the previously out-of-slot sections FIRST to vacate conflicting old slots
      for (const sec of bundle.waitingSections) {
        const res = await submitCourseRegistration({
          id_to_hoc: sec.id_to_hoc,
          is_checked: true,
          isDemo: isDemoFlag,
        });
        if (!res.success) {
          setWatchBundles((prev) =>
            prev.map((b) =>
              b.id === bundle.id
                ? {
                    ...b,
                    status: 'watching',
                    lastMessage: `Chưa đổi được ${sec.ten_mon} (N${sec.nhom_to}): ${res.message}. Tiếp tục canh...`,
                  }
                : b
            )
          );
          showToast('error', `Chưa đổi được ${sec.ten_mon}: ${res.message}`);
          await loadData(forceDemo, true);
          return;
        }
      }

      // Phase 2: Immediately apply all dependent sections
      const failedDeps: string[] = [];
      for (const dep of bundle.dependentSections) {
        const res = await submitCourseRegistration({
          id_to_hoc: dep.id_to_hoc,
          is_checked: true,
          isDemo: isDemoFlag,
        });
        if (!res.success) {
          failedDeps.push(`${dep.ten_mon} (N${dep.nhom_to}): ${res.message}`);
        }
      }

      // Clear related draft entries
      const allKeys = [
        ...bundle.waitingSections.map((s) => s.subjectKey),
        ...bundle.dependentSections.map((s) => s.subjectKey),
      ];
      setDraftChoices((prev) => {
        const next = { ...prev };
        for (const k of allKeys) delete next[k];
        return next;
      });

      if (failedDeps.length > 0) {
        setWatchBundles((prev) =>
          prev.map((b) =>
            b.id === bundle.id
              ? { ...b, status: 'error', lastMessage: failedDeps.join('; ') }
              : b
          )
        );
        showToast('error', `Đã đổi môn canh nhưng có lỗi ở môn đi kèm: ${failedDeps[0]}`);
      } else {
        setWatchBundles((prev) =>
          prev.map((b) =>
            b.id === bundle.id
              ? { ...b, status: 'completed', lastMessage: 'Đã đổi toàn bộ sang TKB mẫu thành công!' }
              : b
          )
        );
        playAlertChime();
        notifyDesktop(
          'HUMG ĐKHP: Đã đổi toàn bộ sang TKB mẫu!',
          `Hoàn tất chuyển đổi ${bundle.waitingSections.length + bundle.dependentSections.length} học phần theo mẫu.`
        );
        showToast('success', 'Đã đổi toàn bộ sang Thời khóa biểu mẫu thành công!');
      }
      await loadData(forceDemo, true);
    },
    [forceDemo, loadData, showToast]
  );

  // Execute action from TemplateImportModal (after explicit user consent!)
  const handleExecuteTemplateAction = async (action: TemplateApplyAction) => {
    if (!data) return;
    setIsExecutingTemplate(true);
    const rows: TemplateExecutionRow[] = [];

    if (
      action.kind === 'apply_immediate' ||
      action.kind === 'apply_partial_keep_full' ||
      action.kind === 'apply_partial_and_watch_full'
    ) {
      for (const sec of action.sectionsToRegister) {
        const res = await submitCourseRegistration({
          id_to_hoc: sec.id_to_hoc,
          is_checked: true,
          isDemo: data.isDemo,
        });
        rows.push({
          label: `${sec.ten_mon} (${sec.ma_mon} - Nhóm ${sec.nhom_to})`,
          success: res.success,
          message: res.message,
        });
        if (res.success) {
          const subjectKey = getSubjectKey(sec);
          setDraftChoices((prev) => {
            const next = { ...prev };
            delete next[subjectKey];
            return next;
          });
        }
      }

      if (action.kind === 'apply_partial_and_watch_full' && action.sectionsToWatch.length > 0) {
        const now = Date.now();
        const mode =
          action.watchMode === 'auto_authorized' && action.explicitlyAuthorized
            ? 'auto_authorized'
            : 'notify_confirm';
        setWatchedItems((prev) => {
          const map = new Map(prev.map((w) => [w.id_to_hoc, w]));
          for (const w of action.sectionsToWatch) {
            const sec = w.targetSection;
            map.set(sec.id_to_hoc, {
              id_to_hoc: sec.id_to_hoc,
              subjectKey: w.subjectKey,
              ma_mon: sec.ma_mon,
              ten_mon: sec.ten_mon,
              nhom_to: sec.nhom_to,
              replacesIdToHoc: w.currentSection?.id_to_hoc,
              mode,
              authorizedAt: mode === 'auto_authorized' ? now : undefined,
              status: 'watching',
              lastCheckedAt: now,
              lastSlCl: sec.sl_cl,
            });
            rows.push({
              label: `${sec.ten_mon} (${sec.ma_mon} - Nhóm ${sec.nhom_to})`,
              success: true,
              message:
                mode === 'auto_authorized'
                  ? 'Đã bật canh slot (Chế độ A: Tự động đăng ký khi có chỗ).'
                  : 'Đã bật canh slot (Chế độ B: Thông báo & hỏi xác nhận khi có chỗ).',
            });
          }
          return Array.from(map.values());
        });
        setIsPollingActive(true);
        setShowWatcherPanel(true);
      }
    } else if (action.kind === 'watch_atomic_bundle') {
      const now = Date.now();
      const mode =
        action.watchMode === 'auto_authorized' && action.explicitlyAuthorized
          ? 'auto_authorized'
          : 'notify_confirm';
      const newBundle: TemplateWatchBundle = {
        id: `bundle_${now}`,
        createdAt: now,
        label: `Đổi đồng bộ TKB mẫu (${action.waitingSections.length + action.dependentSections.length} môn)`,
        waitingSections: action.waitingSections.map((w) => ({
          id_to_hoc: w.targetSection.id_to_hoc,
          subjectKey: w.subjectKey,
          ma_mon: w.targetSection.ma_mon,
          ten_mon: w.targetSection.ten_mon,
          nhom_to: w.targetSection.nhom_to,
          lastSlCl: w.targetSection.sl_cl,
        })),
        dependentSections: action.dependentSections.map((d) => ({
          id_to_hoc: d.id_to_hoc,
          subjectKey: getSubjectKey(d),
          ma_mon: d.ma_mon,
          ten_mon: d.ten_mon,
          nhom_to: d.nhom_to,
        })),
        mode,
        authorizedAt: mode === 'auto_authorized' ? now : undefined,
        status: 'watching',
        lastCheckedAt: now,
      };
      setWatchBundles((prev) => [newBundle, ...prev]);
      setIsPollingActive(true);
      setShowWatcherPanel(true);
      rows.push({
        label: newBundle.label,
        success: true,
        message:
          mode === 'auto_authorized'
            ? 'Đã giữ nguyên TKB hiện tại và bật canh slot đồng bộ (Chế độ A: Tự đổi toàn bộ sang TKB mẫu ngay khi môn canh có chỗ).'
            : 'Đã giữ nguyên TKB hiện tại và bật canh slot đồng bộ (Chế độ B: Thông báo & hỏi xác nhận đổi toàn bộ ngay khi môn canh có chỗ).',
      });
    }

    setTemplateExecRows(rows);
    setIsExecutingTemplate(false);
    await loadData(forceDemo, true);
  };

  // Polling loop for watched out-of-slot sections & atomic template bundles
  const watchersRef = useRef(watchedItems);
  watchersRef.current = watchedItems;
  const bundlesRef = useRef(watchBundles);
  bundlesRef.current = watchBundles;

  const checkWatchedSlotsOnce = useCallback(async () => {
    const activeWatching = watchersRef.current.filter((w) => w.status === 'watching');
    const activeBundles = bundlesRef.current.filter((b) => b.status === 'watching');
    if (activeWatching.length === 0 && activeBundles.length === 0) return;

    const latest = await loadData(forceDemo, true);
    if (!latest) return;
    const sectionById = new Map(latest.sections.map((s) => [s.id_to_hoc, s]));
    const now = Date.now();

    for (const w of activeWatching) {
      const sec = sectionById.get(w.id_to_hoc);
      if (!sec) continue;

      if (sec.sl_cl > 0) {
        if (w.mode === 'auto_authorized' && w.authorizedAt) {
          setWatchedItems((prev) =>
            prev.map((x) =>
              x.id_to_hoc === w.id_to_hoc
                ? { ...x, status: 'registering', lastCheckedAt: now, lastSlCl: sec.sl_cl }
                : x
            )
          );
          const res = await submitCourseRegistration({
            id_to_hoc: w.id_to_hoc,
            is_checked: true,
            isDemo: latest.isDemo,
          });
          setWatchedItems((prev) =>
            prev.map((x) =>
              x.id_to_hoc === w.id_to_hoc
                ? {
                    ...x,
                    status: res.success ? 'registered' : 'error',
                    lastMessage: res.message,
                  }
                : x
            )
          );
          playAlertChime();
          notifyDesktop(
            res.success ? 'HUMG ĐKHP: Đã tự động đăng ký thành công!' : 'HUMG ĐKHP: Lỗi đăng ký slot vừa mở',
            `${w.ten_mon} (Nhóm ${w.nhom_to}): ${res.message}`
          );
          if (res.success) {
            setDraftChoices((prev) => {
              const next = { ...prev };
              delete next[w.subjectKey];
              return next;
            });
            await loadData(forceDemo, true);
          }
        } else {
          setWatchedItems((prev) =>
            prev.map((x) =>
              x.id_to_hoc === w.id_to_hoc
                ? {
                    ...x,
                    status: 'available_waiting_confirm',
                    lastCheckedAt: now,
                    lastSlCl: sec.sl_cl,
                  }
                : x
            )
          );
          playAlertChime();
          notifyDesktop(
            'HUMG ĐKHP: Có slot trống!',
            `${w.ten_mon} (Nhóm ${w.nhom_to}) vừa có ${sec.sl_cl} chỗ trống. Bấm vào để xác nhận đăng ký!`
          );
          showToast(
            'success',
            `${w.ten_mon} (N${w.nhom_to}) vừa mở ${sec.sl_cl} slot! Bấm xác nhận đăng ký ngay.`
          );
        }
      } else {
        setWatchedItems((prev) =>
          prev.map((x) =>
            x.id_to_hoc === w.id_to_hoc ? { ...x, lastCheckedAt: now, lastSlCl: sec.sl_cl } : x
          )
        );
      }
    }

    // Check atomic template watch bundles
    for (const bundle of activeBundles) {
      const updatedWaiting = bundle.waitingSections.map((ws) => {
        const live = sectionById.get(ws.id_to_hoc);
        return { ...ws, lastSlCl: live ? live.sl_cl : ws.lastSlCl ?? 0 };
      });
      const allWaitingAvailable =
        updatedWaiting.length > 0 && updatedWaiting.every((ws) => (ws.lastSlCl ?? 0) > 0);

      if (allWaitingAvailable) {
        if (bundle.mode === 'auto_authorized' && bundle.authorizedAt) {
          await executeTemplateBundle({ ...bundle, waitingSections: updatedWaiting }, latest.isDemo);
        } else {
          setWatchBundles((prev) =>
            prev.map((b) =>
              b.id === bundle.id
                ? {
                    ...b,
                    waitingSections: updatedWaiting,
                    status: 'ready_waiting_confirm',
                    lastCheckedAt: now,
                  }
                : b
            )
          );
          playAlertChime();
          notifyDesktop(
            'HUMG ĐKHP: Môn canh TKB mẫu đã có slot!',
            `${bundle.label} đã sẵn sàng. Bấm để xác nhận đổi toàn bộ sang TKB mẫu!`
          );
          showToast('success', `${bundle.label} đã có slot! Bấm xác nhận để đổi toàn bộ TKB.`);
        }
      } else {
        setWatchBundles((prev) =>
          prev.map((b) =>
            b.id === bundle.id
              ? { ...b, waitingSections: updatedWaiting, lastCheckedAt: now }
              : b
          )
        );
      }
    }
  }, [executeTemplateBundle, forceDemo, loadData, showToast]);

  useEffect(() => {
    if (!isPollingActive || activeWatchersCount === 0) return;
    const jitterMs = Math.floor(Math.random() * 1500);
    const id = window.setInterval(() => {
      checkWatchedSlotsOnce();
    }, pollIntervalSec * 1000 + jitterMs);
    return () => window.clearInterval(id);
  }, [isPollingActive, activeWatchersCount, pollIntervalSec, checkWatchedSlotsOnce]);

  const handleSimulateSlotOpen = async (idToHoc?: string) => {
    const opened = simulateDemoSlotOpen(idToHoc);
    if (!opened) {
      showToast('info', 'Tất cả lớp Demo hiện đều đang còn slot.');
      return;
    }
    showToast('info', `Đã giả lập mở 2 slot trống cho ${opened.ten_mon} (N${opened.nhom_to})!`);
    await checkWatchedSlotsOnce();
    await loadData(true, true);
  };

  const addCount = diffs.filter((d) => d.type === 'add').length;
  const swapCount = diffs.filter((d) => d.type === 'swap').length;
  const dropCount = diffs.filter((d) => d.type === 'drop').length;
  const watchDiffCount = diffs.filter((d) => d.isOutOfSlot).length;

  const scopePlans = useMemo(
    () => allPlans.filter((p) => p.scopeKey === scopeKey).sort((a, b) => b.createdAt - a.createdAt),
    [allPlans, scopeKey]
  );
  const activePlanCount = scopePlans.filter(isPlanActive).length;
  const portalClosed = Boolean(data && !data.isDemo && !data.trongThoiGianDangKy);

  const sendSchedMessage = async (payload: Record<string, unknown>): Promise<{ ok?: boolean; error?: string }> => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      return { ok: false, error: 'Chỉ hoạt động khi chạy dưới dạng Extension.' };
    }
    try {
      return ((await chrome.runtime.sendMessage(payload)) as { ok?: boolean; error?: string }) || { ok: false };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  };

  const handleArmPlan = async (input: ArmPlanInput): Promise<string | null> => {
    if (!data || data.isDemo) return 'Không thể hẹn giờ trong chế độ Demo.';
    const userName = data.userInfo?.userName;
    if (!userName) return 'Chưa xác định được mã sinh viên từ phiên đăng nhập.';
    const snap = getSessionSnapshotForSchedule();
    if (!snap) return 'Chưa có phiên đăng nhập HUMG. Hãy đăng nhập trên tab daotaodaihoc.humg.edu.vn rồi bấm Tải lại.';
    const now = Date.now();
    const counts = {
      add: input.items.filter((i) => i.action === 'add').length,
      swap: input.items.filter((i) => i.action === 'swap').length,
      drop: input.items.filter((i) => i.action === 'drop').length,
    };
    const plan: ScheduledPlan = {
      id: `plan_${now}`,
      scopeKey: userName,
      hocKy: data.hocKyDangKy,
      label: `+${counts.add} thêm · ⇄${counts.swap} đổi · -${counts.drop} hủy`,
      createdAt: now,
      openAt: input.openAt,
      waitWindowMin: input.waitWindowMin,
      maxAttemptsPerItem: input.maxAttemptsPerItem,
      authorizedAt: now,
      status: 'armed',
      items: input.items.map((i) => ({ ...i, status: 'pending', attempts: 0, message: undefined })),
      log: [{ at: now, text: `Đã tạo kế hoạch, hẹn ${new Date(input.openAt).toLocaleString('vi-VN', { hour12: false })}.`, level: 'info' }],
    };
    const res = await sendSchedMessage({
      type: 'HUMG_SCHED_ARM',
      plan,
      credentials: { ...snap, savedAt: now },
    });
    if (!res.ok) return res.error || 'Không lưu được kế hoạch vào bộ chạy nền.';
    showToast('success', 'Đã hẹn giờ tự đăng ký. Có thể đóng tab này, nhưng giữ trình duyệt mở.');
    return null;
  };

  return (
    <div
      data-bs-theme={colorMode}
      className="bs-root fixed inset-0 z-[2147483640] flex flex-col overflow-hidden"
    >
      {/* Bootstrap 6.0 Navbar */}
      <header className="bs-navbar h-14 px-4 flex items-center justify-between gap-3 shrink-0 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-md bg-white/20 border border-white/30 flex items-center justify-center font-black text-sm shrink-0">
            H
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight truncate">
                HUMG ĐKHP Thông Minh
              </h1>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                  forceDemo
                    ? 'bg-purple-500/30 text-purple-100 border border-purple-300/50'
                    : 'bg-emerald-500/30 text-emerald-100 border border-emerald-300/50'
                }`}
              >
                {forceDemo ? 'DEMO MODE' : 'LIVE · HUMG'}
              </span>
            </div>
            <p className="text-[11px] text-white/80 truncate">
              {data?.hocKyDangKy || 'Đang tải dữ liệu học kỳ...'}
              {data?.userInfo?.userName ? ` · SV: ${data.userInfo.userName}` : ''}
              {data?.userInfo?.lop ? ` (${data.userInfo.lop})` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Bootstrap 6.0 Light / Dark Mode Switcher */}
          <div
            className="flex items-center gap-1 p-0.5 rounded-md bg-black/25 border border-white/20 text-[11px]"
            title="Chuyển giao diện Bootstrap 6.0 Sáng / Tối"
          >
            <button
              type="button"
              onClick={() => handleChangeColorMode('light')}
              className={`px-2 py-1 rounded font-semibold transition inline-flex items-center gap-1 cursor-pointer ${
                colorMode === 'light'
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => handleChangeColorMode('dark')}
              className={`px-2 py-1 rounded font-semibold transition inline-flex items-center gap-1 cursor-pointer ${
                colorMode === 'dark'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
          </div>

          {canUseLive && (
            <button
              type="button"
              onClick={() => {
                setForceDemo((v) => !v);
                setDraftChoices({});
                setFocusedSubjectKey(null);
              }}
              className="bs-navbar-btn text-xs px-2.5 py-1.5 inline-flex items-center gap-1.5 cursor-pointer"
              title="Chuyển giữa dữ liệu thật từ tài khoản HUMG và chế độ Demo"
            >
              {forceDemo ? <Database className="w-3.5 h-3.5 text-emerald-300" /> : <FlaskConical className="w-3.5 h-3.5 text-purple-200" />}
              {forceDemo ? 'Dùng dữ liệu thật' : 'Chế độ Demo'}
            </button>
          )}

          {forceDemo && (
            <button
              type="button"
              onClick={() => {
                resetDemoState();
                setDraftChoices({});
                setWatchedItems([]);
                setWatchBundles([]);
                loadData(true);
                showToast('info', 'Đã khôi phục dữ liệu Demo mặc định.');
              }}
              className="bs-navbar-btn text-xs px-2.5 py-1.5 inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Demo
            </button>
          )}

          <button
            type="button"
            onClick={() => loadData(forceDemo)}
            disabled={loading}
            className="bs-navbar-btn text-xs px-2.5 py-1.5 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Tải lại
          </button>

          {data && (
            <button
              type="button"
              onClick={() => {
                setTemplateExecRows(null);
                setShowTemplateModal(true);
              }}
              title="Sao chép mẫu Thời khóa biểu hiện tại hoặc nhập mẫu TKB để đăng ký giống mẫu"
              className="bs-navbar-btn text-xs px-2.5 py-1.5 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5 text-amber-300" />
              Mẫu TKB
            </button>
          )}

          {onCloseOverlay ? (
            <button
              type="button"
              onClick={onCloseOverlay}
              className="bs-navbar-btn text-xs px-3 py-1.5 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Giao diện gốc HUMG
            </button>
          ) : (
            <button
              type="button"
              onClick={focusOrOpenHumgPortal}
              title="Chuyển sang tab cổng đào tạo daotaodaihoc.humg.edu.vn"
              className="bs-navbar-btn text-xs px-3 py-1.5 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Tab đào tạo HUMG
            </button>
          )}
        </div>
      </header>

      {/* Prominent Mode B Slot-Opened Alert Banner (Individual & Atomic Template Bundles) */}
      {(readyToConfirmWatchers.length > 0 || readyToConfirmBundles.length > 0) && (
        <div className="px-4 py-2.5 bg-emerald-600 text-white flex items-center justify-between gap-3 flex-wrap shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium">
            <Sparkles className="w-4 h-4 shrink-0 animate-bounce" />
            <span>
              <strong>SLOT TRỐNG VỪA MỞ!</strong>{' '}
              {[
                ...readyToConfirmWatchers.map(
                  (w) => `${w.ten_mon} (N${w.nhom_to} · còn ${w.lastSlCl} chỗ)`
                ),
                ...readyToConfirmBundles.map((b) => b.label),
              ].join(' | ')}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {readyToConfirmWatchers.map((w) => (
              <button
                key={w.id_to_hoc}
                type="button"
                onClick={() => handleConfirmRegisterWatchedNow(w)}
                className="bs-btn text-xs px-3 py-1 bg-white text-emerald-800 font-bold hover:bg-emerald-50 shadow-xs cursor-pointer"
              >
                Xác nhận ĐK {w.ma_mon} (N{w.nhom_to})
              </button>
            ))}
            {readyToConfirmBundles.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => executeTemplateBundle(b, Boolean(data?.isDemo))}
                className="bs-btn text-xs px-3 py-1 bg-white text-emerald-800 font-bold hover:bg-emerald-50 shadow-xs cursor-pointer"
              >
                Xác nhận đổi toàn bộ TKB mẫu ngay
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Portal closed banner: the student can still plan & schedule */}
      {portalClosed && data && (
        <div className="px-4 py-2 bg-amber-500 text-white flex items-center justify-between gap-3 flex-wrap text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <AlarmClock className="w-4 h-4 shrink-0" />
            <span className="min-w-0">
              <strong>Cổng ĐKHP đang đóng.</strong>{' '}
              {data.catalogSource === 'cache'
                ? `Đang dùng danh sách lớp đệm lúc ${new Date(data.catalogCachedAt || 0).toLocaleString('vi-VN', { hour12: false })}.`
                : data.catalogSource === 'registered_only'
                  ? `Chỉ có ${data.registered.length} môn nhà trường đã đăng ký sẵn.`
                  : ''}{' '}
              Xếp TKB nháp rồi hẹn giờ để extension tự đăng ký khi cổng mở.
              {data.portalClosedMessage ? ` (Cổng báo: ${data.portalClosedMessage})` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowSchedulePanel(true)}
            className="bs-btn text-xs px-3 py-1 bg-white text-amber-800 font-bold hover:bg-amber-50 cursor-pointer"
          >
            Hẹn giờ đăng ký
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-16 right-4 z-50 px-3.5 py-2.5 rounded-xl shadow-lg border text-xs font-medium flex items-center gap-2 max-w-sm ${
            toast.kind === 'error'
              ? 'bg-red-600 text-white border-red-700'
              : toast.kind === 'success'
                ? 'bg-emerald-600 text-white border-emerald-700'
                : 'bg-slate-800 text-white border-slate-700'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-80 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      {loading && !data ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 bs-muted">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
          <p className="text-sm font-medium">Đang tải danh sách học phần & thời khóa biểu...</p>
        </div>
      ) : errorMsg && !data ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md bs-card p-6 text-center space-y-3 shadow-sm">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
            <h2 className="text-base font-bold">Chưa tải được dữ liệu trực tiếp</h2>
            <p className="text-xs bs-muted leading-relaxed">{errorMsg}</p>
            <div className="flex items-center justify-center gap-2 pt-2 flex-wrap">
              <button
                type="button"
                onClick={focusOrOpenHumgPortal}
                className="bs-btn-outline px-4 py-2 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Mở tab HUMG
              </button>
              <button
                type="button"
                onClick={() => loadData(false)}
                className="bs-btn-primary px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Thử tải lại
              </button>
              <button
                type="button"
                onClick={() => setForceDemo(true)}
                className="bs-btn-outline px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Mở chế độ Demo
              </button>
            </div>
          </div>
        </div>
      ) : data ? (
        <main className="flex-1 min-h-0 flex overflow-hidden">
          {sidebarOpen && (
            <div className="w-full lg:w-[400px] xl:w-[440px] shrink-0 min-h-0 overflow-hidden">
              <CourseSidebar
                sections={data.sections}
                registered={data.registered}
                draftChoices={draftChoices}
                dieuKienLoc={data.dieuKienLoc}
                userLop={data.userInfo?.lop}
                semesterTimeline={semesterTimeline}
                focusedSubjectKey={focusedSubjectKey}
                onSelectSection={handleSelectSection}
                onRemoveSubject={handleRemoveSubject}
                onFocusSubject={setFocusedSubjectKey}
                onHoverSection={setHoveredSection}
                onCollapseSidebar={() => setSidebarOpen(false)}
              />
            </div>
          )}
          <div className="flex-1 min-w-0 min-h-0 overflow-hidden">
            <LiveTimetable
              blocks={timetableState.blocks}
              allSections={data.sections}
              focusedSubjectKey={focusedSubjectKey}
              outOfSlotCount={timetableState.outOfSlotCount}
              conflictCount={timetableState.conflictCount}
              semesterHalf={semesterHalf}
              semesterTimeline={semesterTimeline}
              firstHalfOnlyCount={timetableState.firstHalfOnlyCount}
              secondHalfOnlyCount={timetableState.secondHalfOnlyCount}
              sidebarOpen={sidebarOpen}
              onToggleSidebar={() => setSidebarOpen((v) => !v)}
              onChangeSemesterHalf={setSemesterHalf}
              onFocusSubject={setFocusedSubjectKey}
              onSwapToSection={handleSelectSection}
              onRemoveSubject={handleRemoveSubject}
            />
          </div>
        </main>
      ) : null}

      {/* Sticky Bottom Action Bar */}
      <footer className="bs-surface h-14 px-4 border-t flex items-center justify-between gap-3 shrink-0 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
        <div className="flex items-center gap-3 flex-wrap text-xs">
          <div className="flex items-center gap-1.5">
            <span className="bs-muted">Tổng tín chỉ:</span>
            <span
              className={`font-extrabold text-sm ${
                data && data.soTinChiMin > 0 && timetableState.totalCredits < data.soTinChiMin
                  ? 'text-amber-500'
                  : ''
              }`}
            >
              {timetableState.totalCredits} TC
            </span>
            {data && data.soTinChiMin > 0 && (
              <span className="text-[11px] bs-muted">(tối thiểu {data.soTinChiMin})</span>
            )}
          </div>

          <div className="h-4 w-px bs-border border-l hidden sm:block" />

          {/* Draft Change Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {diffs.length === 0 ? (
              <span className="bs-muted">Chưa có thay đổi nháp so với cổng đào tạo</span>
            ) : (
              <>
                {addCount > 0 && (
                  <span className="bs-badge-primary px-2 py-0.5 rounded-full font-semibold">
                    +{addCount} thêm mới
                  </span>
                )}
                {swapCount > 0 && (
                  <span className="bs-badge-info px-2 py-0.5 rounded-full font-semibold">
                    ⇄ {swapCount} đổi giờ
                  </span>
                )}
                {dropCount > 0 && (
                  <span className="bs-badge-danger px-2 py-0.5 rounded-full font-semibold">
                    -{dropCount} hủy môn
                  </span>
                )}
                {watchDiffCount > 0 && (
                  <span className="bs-badge-danger px-2 py-0.5 rounded-full font-bold">
                    ● {watchDiffCount} hết slot (canh chỗ)
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Scheduled pre-registration trigger */}
          <button
            type="button"
            onClick={() => {
              setShowSchedulePanel((v) => !v);
              setShowWatcherPanel(false);
            }}
            className={`bs-btn text-xs px-3 py-2 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
              activePlanCount > 0 ? 'bs-badge-primary' : 'bs-btn-outline'
            }`}
          >
            <AlarmClock className="w-3.5 h-3.5" />
            Hẹn giờ ({activePlanCount})
          </button>

          {/* Watcher Drawer Trigger */}
          <button
            type="button"
            onClick={() => {
              setShowWatcherPanel((v) => !v);
              setShowSchedulePanel(false);
            }}
            className={`bs-btn text-xs px-3 py-2 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
              readyToConfirmWatchers.length > 0 || readyToConfirmBundles.length > 0
                ? 'bg-emerald-600 text-white border border-emerald-600 animate-pulse'
                : activeWatchersCount > 0
                  ? 'bs-badge-danger'
                  : 'bs-btn-outline'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            Canh slot ({activeWatchersCount})
          </button>

          {diffs.length > 0 && (
            <button
              type="button"
              onClick={handleResetDraft}
              className="bs-btn-outline text-xs px-3 py-2 font-medium cursor-pointer"
            >
              Hoàn tác nháp
            </button>
          )}

          <button
            type="button"
            disabled={diffs.length === 0}
            onClick={() => {
              if (portalClosed) {
                setShowWatcherPanel(false);
                setShowSchedulePanel(true);
                return;
              }
              setExecutionResults(null);
              setShowConfirmModal(true);
            }}
            title={portalClosed ? 'Cổng đang đóng — lưu bản nháp thành kế hoạch hẹn giờ' : undefined}
            className="bs-btn-primary text-xs sm:text-sm px-4 py-2 font-bold disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition"
          >
            {portalClosed ? <AlarmClock className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
            {portalClosed ? `Hẹn giờ đăng ký (${diffs.length})` : `Xác nhận & Đăng ký (${diffs.length})`}
          </button>
        </div>
      </footer>

      {/* Scheduled pre-registration panel */}
      {data && (
        <ScheduledRegistrationPanel
          isOpen={showSchedulePanel}
          data={data}
          diffs={diffs}
          plans={scopePlans}
          onClose={() => setShowSchedulePanel(false)}
          onArm={handleArmPlan}
          onCancel={(id) => void sendSchedMessage({ type: 'HUMG_SCHED_CANCEL', id })}
          onRemove={(id) => void sendSchedMessage({ type: 'HUMG_SCHED_REMOVE', id })}
          onRunNow={(id) => void sendSchedMessage({ type: 'HUMG_SCHED_RUN_NOW', id })}
        />
      )}

      {/* Slot Watcher Panel */}
      <SlotWatcherPanel
        isOpen={showWatcherPanel}
        watchedItems={watchedItems}
        watchBundles={watchBundles}
        isPollingActive={isPollingActive}
        pollIntervalSec={pollIntervalSec}
        isDemo={Boolean(data?.isDemo)}
        onClose={() => setShowWatcherPanel(false)}
        onTogglePolling={() => setIsPollingActive((v) => !v)}
        onChangePollInterval={setPollIntervalSec}
        onRemoveWatcher={(id) =>
          setWatchedItems((prev) => prev.filter((w) => w.id_to_hoc !== id))
        }
        onRemoveBundle={(bundleId) =>
          setWatchBundles((prev) => prev.filter((b) => b.id !== bundleId))
        }
        onConfirmRegisterNow={handleConfirmRegisterWatchedNow}
        onConfirmExecuteBundleNow={(bundle) =>
          executeTemplateBundle(bundle, Boolean(data?.isDemo))
        }
        onSimulateSlotOpen={data?.isDemo ? handleSimulateSlotOpen : undefined}
      />

      {/* Template Copy / Import Modal */}
      {showTemplateModal && data && (
        <TemplateImportModal
          allSections={data.sections}
          registered={data.registered}
          draftChoices={draftChoices}
          hocKyDangKy={data.hocKyDangKy}
          isDemo={data.isDemo}
          isExecuting={isExecutingTemplate}
          executionRows={templateExecRows}
          onClose={() => {
            setShowTemplateModal(false);
            setTemplateExecRows(null);
          }}
          onExecuteAction={handleExecuteTemplateAction}
        />
      )}

      {/* Explicit Confirmation Modal */}
      {showConfirmModal && data && (
        <ConfirmRegistrationModal
          diffs={diffs}
          totalCredits={timetableState.totalCredits}
          minCredits={data.soTinChiMin}
          conflictCount={timetableState.conflictCount}
          isDemo={data.isDemo}
          isExecuting={isExecuting}
          results={executionResults}
          onClose={() => {
            setShowConfirmModal(false);
            setExecutionResults(null);
          }}
          onConfirmExecute={handleConfirmExecute}
        />
      )}
    </div>
  );
};
