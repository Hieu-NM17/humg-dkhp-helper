export interface DieuKienLoc {
  gia_tri: number;
  mieu_ta: string;
  is_mac_dinh?: boolean;
}

export interface LookupItem {
  ma: string;
  ten: string;
  ten_eg?: string;
}

export interface RawToHoc {
  id_to_hoc: string;
  id_mon: string;
  ma_mon: string;
  ten_mon?: string;
  nhom_to: string;
  to?: string;
  so_tc: string | number;
  lop?: string;
  ds_lop?: string[];
  ds_khoa?: string[];
  sl_cp: number; // Chi tieu
  sl_dk: number; // Da dang ky
  sl_cl: number; // Con lai
  tkb?: string; // HTML string separated by <hr>
  lich_thi?: string;
  gc_to_hoc?: string;
  gc_enable?: string;
  enable: boolean;
  is_dk: boolean;
  is_rot?: boolean;
  is_ctdt?: boolean;
  is_chctdt?: boolean;
  is_ctdtng2?: boolean;
  is_chctdtng2?: boolean;
}

export interface RawKqDkmh {
  id_kqdk: string;
  ngay_dang_ky?: string;
  enable_xoa: boolean;
  dien_giai_enable_xoa?: string;
  hoc_phi?: number;
  to_hoc: RawToHoc;
}

export interface DateRange {
  startMs: number;
  endMs: number;
}

export type SemesterHalfFilter = 'all' | 'first_half' | 'second_half';
export type SessionHalfSpan = 'full' | 'first_half' | 'second_half';

export interface SemesterTimeline {
  hasSplitData: boolean;
  minMs?: number;
  maxMs?: number;
  midMs?: number;
  minWeek?: number;
  maxWeek?: number;
  midWeek?: number;
  firstHalfLabel: string;
  secondHalfLabel: string;
}

export interface ParsedSession {
  /** 2 = Thứ 2 ... 7 = Thứ 7, 8 = Chủ nhật */
  dayOfWeek: number;
  dayLabel: string;
  startPeriod: number;
  endPeriod: number;
  periodCount: number;
  room: string;
  campus: string;
  lecturer: string;
  weeksText: string;
  dateRanges: DateRange[];
  weekNumbers: number[];
  rawText: string;
}

export interface CourseSection extends RawToHoc {
  ten_mon: string;
  so_tc_num: number;
  sessions: ParsedSession[];
  unparsedLines: string[];
  /** Searchable normalized text (no diacritics, lowercase) */
  searchIndex: string;
}

export interface RegisteredCourse {
  id_kqdk: string;
  ngay_dang_ky?: string;
  enable_xoa: boolean;
  dien_giai_enable_xoa?: string;
  section: CourseSection;
}

/**
 * Where the course catalog (list of sections) came from:
 * - live: fresh `w-locdsnhomto` while the portal is open
 * - cache: last catalog cached by the extension during an earlier open window (slots may be stale)
 * - registered_only: portal closed & no cache -> only sections the school already registered for you
 */
export type CatalogSource = 'live' | 'cache' | 'registered_only';

export interface DkmhPortalData {
  isDemo: boolean;
  hocKyDangKy: string;
  ghiChuDkmh: string;
  trongThoiGianDangKy: boolean;
  catalogSource?: CatalogSource;
  /** Timestamp of the cached catalog when catalogSource === 'cache' */
  catalogCachedAt?: number;
  /** Message returned by the portal when it refused to list sections (e.g. outside registration time) */
  portalClosedMessage?: string;
  soTinChiMin: number;
  sections: CourseSection[];
  registered: RegisteredCourse[];
  dieuKienLoc: DieuKienLoc[];
  dsKhoa: LookupItem[];
  dsLop: LookupItem[];
  userInfo: {
    userName?: string;
    name?: string;
    lop?: string;
    lop2?: string;
  } | null;
  rateLimit: {
    enabled: boolean;
    minIntervalSec: number;
    maxPerMinute: number;
  };
  fetchedAt: number;
}

/**
 * Draft plan keyed by subject identity (id_mon || ma_mon):
 * - If not in map: keep official server state as-is.
 * - If mapped to a section `id_to_hoc`: user wants this section (add new or swap from old).
 * - If mapped to `null`: user wants to drop the currently registered section for this subject.
 */
export type DraftChoices = Record<string, string | null>;

export type WatcherMode = 'notify_confirm' | 'auto_authorized';

export interface WatchedSlotItem {
  id_to_hoc: string;
  subjectKey: string;
  ma_mon: string;
  ten_mon: string;
  nhom_to: string;
  /** If replacing an already-registered section, we keep it intact until swap succeeds */
  replacesIdToHoc?: string;
  mode: WatcherMode;
  /** Explicit timestamp when user consented to auto_authorized mode */
  authorizedAt?: number;
  status: 'watching' | 'available_waiting_confirm' | 'registering' | 'registered' | 'error';
  lastCheckedAt?: number;
  lastSlCl?: number;
  lastMessage?: string;
}

export type TimetableBlockKind =
  | 'registered'        // Officially registered, unchanged
  | 'preview_add'       // New course previewed/selected in draft (available)
  | 'preview_swap'      // Swapped to a different time slot of a registered course (available)
  | 'out_of_slot'       // Selected/swapped slot is FULL (sl_cl === 0) -> RED warning
  | 'ghost_alternative' // Suggested alternative slot when user clicks a course on the grid
  | 'hover_preview';    // Temporary hover preview from course list

export interface TimetableBlock {
  key: string;
  section: CourseSection;
  session: ParsedSession;
  kind: TimetableBlockKind;
  halfSpan: SessionHalfSpan;
  hasConflict: boolean;
  conflictWithTitles: string[];
  isSelectedSubject: boolean;
  isWatched: boolean;
  replacesSection?: CourseSection;
}

export type DiffActionType = 'add' | 'swap' | 'drop' | 'watch_add' | 'watch_swap';

export interface DraftDiffItem {
  type: DiffActionType;
  subjectKey: string;
  ma_mon: string;
  ten_mon: string;
  so_tc: number;
  targetSection?: CourseSection;
  previousSection?: CourseSection;
  isOutOfSlot: boolean;
  warning?: string;
}

export interface ExecutionItemResult {
  item: DraftDiffItem;
  success: boolean;
  needsChoiceConfirm?: boolean;
  prerequisiteWarning?: string;
  message: string;
}

export interface TimetableTemplateItem {
  ma_mon: string;
  ten_mon?: string;
  id_to_hoc?: string;
  nhom_to: string;
  to?: string;
}

export interface TimetableTemplate {
  type: 'humg-tkb-template';
  version: 1;
  hocKy?: string;
  exportedAt: string;
  items: TimetableTemplateItem[];
}

// ───────────────────────── Scheduled pre-registration ─────────────────────────

export type ScheduledActionType = 'add' | 'swap' | 'drop';

export interface ScheduledSectionRef {
  id_to_hoc?: string;
  nhom_to: string;
  to?: string;
}

export type ScheduledItemStatus = 'pending' | 'success' | 'failed' | 'skipped';

export type ScheduledFallbackMode = 'none' | 'auto' | 'list';

export interface ScheduledPlanItem {
  key: string;
  action: ScheduledActionType;
  subjectKey: string;
  ma_mon: string;
  ten_mon: string;
  so_tc: number;
  /** Section to register (add / swap). Resolved by id_to_hoc first, then ma_mon + nhom_to (+ to). */
  target?: ScheduledSectionRef;
  /** Section currently registered (swap / drop) */
  previous?: ScheduledSectionRef;
  /**
   * Backup groups when the main target is full / missing / rejected at opening time:
   * - 'none': only the main target
   * - 'auto': explicit `fallbacks` first, then any other group of the subject that still has seats
   *           and does not clash with the planned timetable
   * - 'list': only the explicit `fallbacks` (priority order)
   */
  fallbackMode?: ScheduledFallbackMode;
  fallbacks?: ScheduledSectionRef[];
  /** Section actually registered (differs from `target` when a backup group was used) */
  usedSection?: ScheduledSectionRef & { isFallback: boolean };
  status: ScheduledItemStatus;
  attempts: number;
  message?: string;
  doneAt?: number;
}

export type ScheduledPlanStatus =
  | 'armed'          // Waiting for the scheduled time
  | 'waiting_open'   // Scheduled time reached, polling until the portal actually opens
  | 'running'        // Portal open, executing items
  | 'completed'      // Every item succeeded / skipped
  | 'partial'        // Some items failed
  | 'failed'         // Nothing succeeded
  | 'expired'        // Portal never opened within the waiting window
  | 'cancelled';

export interface ScheduledPlanLogEntry {
  at: number;
  text: string;
  level?: 'info' | 'success' | 'error';
}

export interface ScheduledPlan {
  id: string;
  /** Student code (userName) the plan belongs to */
  scopeKey: string;
  hocKy: string;
  label: string;
  createdAt: number;
  /** Moment the portal is expected to open (ms epoch) */
  openAt: number;
  /** Keep polling for this many minutes after openAt if the portal is still closed */
  waitWindowMin: number;
  /** Retries per item while the portal is open (slot full / transient errors) */
  maxAttemptsPerItem: number;
  /** Explicit consent timestamp — the background worker refuses to run plans without it */
  authorizedAt: number;
  status: ScheduledPlanStatus;
  items: ScheduledPlanItem[];
  log: ScheduledPlanLogEntry[];
  lastCheckAt?: number;
  lastMessage?: string;
  startedAt?: number;
  completedAt?: number;
  /** Runner lock heartbeat (prevents two service-worker loops running the same plan) */
  runnerHeartbeatAt?: number;
}

export interface ScheduledCredentials {
  currentUserRaw: string;
  currentUserInfoRaw?: string | null;
  idpc?: string | null;
  nganh?: string | null;
  settingDangNhapRaw?: string | null;
  savedAt: number;
}

export interface TemplateBundleSectionRef {
  id_to_hoc: string;
  subjectKey: string;
  ma_mon: string;
  ten_mon: string;
  nhom_to: string;
  lastSlCl?: number;
}

export interface TemplateWatchBundle {
  id: string;
  createdAt: number;
  label: string;
  /** Out-of-slot sections watched first so old slots are vacated cleanly */
  waitingSections: TemplateBundleSectionRef[];
  /** Dependent sections to apply immediately once waitingSections succeed */
  dependentSections: TemplateBundleSectionRef[];
  mode: WatcherMode;
  authorizedAt?: number;
  status: 'watching' | 'ready_waiting_confirm' | 'executing' | 'completed' | 'error';
  lastCheckedAt?: number;
  lastMessage?: string;
}
