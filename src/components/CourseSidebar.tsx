import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  Filter,
  PanelLeftClose,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CourseSection,
  DieuKienLoc,
  DraftChoices,
  RegisteredCourse,
  SemesterTimeline,
} from '../types/dkmh';
import {
  classifySectionHalf,
  DAY_LABELS,
  normalizeVietnamese,
  sectionsConflict,
} from '../lib/tkbParser';
import { computeEffectiveSelections, getSubjectKey } from '../lib/draftEngine';

interface CourseSidebarProps {
  sections: CourseSection[];
  registered: RegisteredCourse[];
  draftChoices: DraftChoices;
  dieuKienLoc: DieuKienLoc[];
  userLop?: string;
  semesterTimeline: SemesterTimeline;
  focusedSubjectKey: string | null;
  onSelectSection: (section: CourseSection) => void;
  onRemoveSubject: (subjectKey: string) => void;
  onFocusSubject: (subjectKey: string | null) => void;
  onHoverSection: (section: CourseSection | null) => void;
  onCollapseSidebar?: () => void;
}

interface SubjectGroup {
  subjectKey: string;
  ma_mon: string;
  ten_mon: string;
  so_tc: number;
  sections: CourseSection[];
  registeredSection?: CourseSection;
  activeDraftSection?: CourseSection;
  isMarkedDrop: boolean;
}

export const CourseSidebar: React.FC<CourseSidebarProps> = ({
  sections,
  registered,
  draftChoices,
  dieuKienLoc,
  userLop,
  semesterTimeline,
  focusedSubjectKey,
  onSelectSection,
  onRemoveSubject,
  onFocusSubject,
  onHoverSection,
  onCollapseSidebar,
}) => {
  const [query, setQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<number>(-1);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyNoConflict, setOnlyNoConflict] = useState(false);
  const [dayFilter, setDayFilter] = useState<number | null>(null);
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});

  const effectiveSelections = useMemo(
    () => computeEffectiveSelections(sections, registered, draftChoices),
    [sections, registered, draftChoices]
  );

  const regBySubject = useMemo(() => {
    const map = new Map<string, CourseSection>();
    for (const r of registered) {
      map.set(getSubjectKey(r.section), r.section);
    }
    return map;
  }, [registered]);

  const activeBySubject = useMemo(() => {
    const map = new Map<string, CourseSection>();
    for (const e of effectiveSelections) {
      map.set(e.subjectKey, e.section);
    }
    return map;
  }, [effectiveSelections]);

  const conflictSectionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const sec of sections) {
      const subjectKey = getSubjectKey(sec);
      const otherSessions = effectiveSelections
        .filter((e) => e.subjectKey !== subjectKey)
        .flatMap((e) => e.section.sessions);
      if (sec.sessions.length > 0 && sectionsConflict(sec.sessions, otherSessions)) {
        ids.add(sec.id_to_hoc);
      }
    }
    return ids;
  }, [sections, effectiveSelections]);

  const groupedSubjects = useMemo<SubjectGroup[]>(() => {
    const tokens = normalizeVietnamese(query).split(/\s+/).filter(Boolean);
    const groups = new Map<string, SubjectGroup>();

    for (const sec of sections) {
      // Scope filter
      if (scopeFilter === 0 && userLop) {
        const matchLop =
          (sec.ds_lop || []).some((l) => l?.toLowerCase() === userLop.toLowerCase()) ||
          sec.lop?.toLowerCase() === userLop.toLowerCase();
        if (!matchLop) continue;
      } else if (scopeFilter === 1 && !sec.is_rot) {
        continue;
      } else if (scopeFilter === 2 && !sec.is_ctdt) {
        continue;
      } else if (scopeFilter === 6 && !sec.is_chctdt) {
        continue;
      }

      if (onlyAvailable && sec.sl_cl <= 0) continue;
      if (onlyNoConflict && conflictSectionIds.has(sec.id_to_hoc)) continue;
      if (dayFilter !== null && !sec.sessions.some((s) => s.dayOfWeek === dayFilter)) continue;

      if (tokens.length > 0 && !tokens.every((t) => sec.searchIndex.includes(t))) {
        continue;
      }

      const key = getSubjectKey(sec);
      let grp = groups.get(key);
      if (!grp) {
        grp = {
          subjectKey: key,
          ma_mon: sec.ma_mon,
          ten_mon: sec.ten_mon,
          so_tc: sec.so_tc_num,
          sections: [],
          registeredSection: regBySubject.get(key),
          activeDraftSection: activeBySubject.get(key),
          isMarkedDrop: draftChoices[key] === null && regBySubject.has(key),
        };
        groups.set(key, grp);
      }
      grp.sections.push(sec);
    }

    const list = Array.from(groups.values());
    for (const g of list) {
      g.sections.sort((a, b) => a.nhom_to.localeCompare(b.nhom_to));
    }
    // Prioritize selected/registered subjects or alphabetical
    list.sort((a, b) => {
      const aActive = a.activeDraftSection ? 0 : 1;
      const bActive = b.activeDraftSection ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return a.ten_mon.localeCompare(b.ten_mon, 'vi');
    });
    return list;
  }, [
    sections,
    query,
    scopeFilter,
    userLop,
    onlyAvailable,
    onlyNoConflict,
    dayFilter,
    conflictSectionIds,
    regBySubject,
    activeBySubject,
    draftChoices,
  ]);

  const toggleExpand = (key: string) => {
    setExpandedSubjects((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));
  };

  const resetFilters = () => {
    setQuery('');
    setScopeFilter(-1);
    setOnlyAvailable(false);
    setOnlyNoConflict(false);
    setDayFilter(null);
  };

  const hasFilters = query || scopeFilter !== -1 || onlyAvailable || onlyNoConflict || dayFilter !== null;

  return (
    <aside className="bs-surface flex flex-col h-full border-r select-none">
      {/* Search & Filter Header */}
      <div className="bs-surface-tertiary p-3.5 border-b space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-blue-500" />
            <h2 className="text-sm font-bold">Danh sách học phần</h2>
            <span className="bs-badge-primary text-xs font-medium px-2 py-0.5 rounded-full">
              {groupedSubjects.length} môn
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs bs-muted hover:text-blue-500 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Xóa lọc
              </button>
            )}
            {onCollapseSidebar && (
              <button
                type="button"
                onClick={onCollapseSidebar}
                title="Thu gọn / ẩn danh sách học phần để mở rộng Thời khóa biểu"
                className="bs-btn-outline px-2 py-1 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
                Ẩn
              </button>
            )}
          </div>
        </div>

        {/* Instant Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 bs-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm mã môn, tên môn, giảng viên, phòng, cơ sở, thứ..."
            className="bs-input w-full pl-9 pr-8 py-2 text-sm transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 bs-muted hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Scope Selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(Number(e.target.value))}
            className="bs-input text-xs px-2 py-1.5 flex-1 min-w-[140px]"
          >
            <option value={-1}>Tất cả học phần mở</option>
            {dieuKienLoc
              .filter((d) => [0, 1, 2, 6].includes(d.gia_tri))
              .map((d) => (
                <option key={d.gia_tri} value={d.gia_tri}>
                  {d.mieu_ta}
                </option>
              ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyNoConflict((v) => !v)}
            className={`bs-btn text-xs px-2.5 py-1.5 font-medium transition cursor-pointer ${
              onlyNoConflict
                ? 'bg-emerald-600 text-white border border-emerald-600 shadow-xs'
                : 'bs-btn-outline'
            }`}
          >
            Không trùng lịch
          </button>

          <button
            type="button"
            onClick={() => setOnlyAvailable((v) => !v)}
            className={`bs-btn text-xs px-2.5 py-1.5 font-medium transition cursor-pointer ${
              onlyAvailable ? 'bs-btn-primary shadow-xs' : 'bs-btn-outline'
            }`}
          >
            Còn slot
          </button>
        </div>

        {/* Day of Week Filter Pills */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          <span className="text-[11px] bs-muted mr-1 shrink-0">Thứ:</span>
          {[2, 3, 4, 5, 6, 7, 8].map((day) => {
            const active = dayFilter === day;
            return (
              <button
                key={day}
                type="button"
                onClick={() => setDayFilter(active ? null : day)}
                className={`text-[11px] px-2 py-0.5 rounded-full font-medium transition shrink-0 cursor-pointer ${
                  active ? 'bs-btn-primary' : 'bs-btn-outline'
                }`}
              >
                {day === 8 ? 'CN' : `T${day}`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Course List */}
      <div className="bs-surface-tertiary flex-1 overflow-y-auto humg-scroll p-2.5 space-y-2.5">
        {groupedSubjects.length === 0 ? (
          <div className="text-center py-12 px-4 bs-muted">
            <Search className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm font-medium">Không tìm thấy học phần phù hợp</p>
            <p className="text-xs mt-1">Thử bỏ bớt bộ lọc hoặc nhập từ khóa ngắn hơn.</p>
          </div>
        ) : (
          groupedSubjects.map((group) => {
            const isExpanded = expandedSubjects[group.subjectKey] ?? true;
            const isFocused = focusedSubjectKey === group.subjectKey;
            const hasDraftSwap =
              group.registeredSection &&
              group.activeDraftSection &&
              group.registeredSection.id_to_hoc !== group.activeDraftSection.id_to_hoc;
            const hasDraftAdd = !group.registeredSection && Boolean(group.activeDraftSection);
            const activeOutOfSlot =
              group.activeDraftSection &&
              (hasDraftSwap || hasDraftAdd) &&
              group.activeDraftSection.sl_cl <= 0;

            return (
              <div
                key={group.subjectKey}
                className={`bs-card shadow-2xs transition overflow-hidden ${
                  isFocused
                    ? 'ring-2 ring-purple-500/70'
                    : activeOutOfSlot
                      ? 'border-red-500'
                      : group.activeDraftSection
                        ? 'border-blue-500/60'
                        : ''
                }`}
              >
                {/* Subject Group Header */}
                <div
                  onClick={() => toggleExpand(group.subjectKey)}
                  className="bs-card-header bs-row-hover flex items-start justify-between gap-2 p-2.5 cursor-pointer"
                >
                  <div className="flex items-start gap-1.5 min-w-0">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 bs-muted mt-0.5 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 bs-muted mt-0.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="bs-badge-neutral text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded">
                          {group.ma_mon}
                        </span>
                        <span className="text-[11px] font-medium bs-muted">
                          {group.so_tc} TC · {group.sections.length} nhóm
                        </span>
                      </div>
                      <h3 className="text-[13px] font-semibold leading-snug mt-0.5 truncate" title={group.ten_mon}>
                        {group.ten_mon}
                      </h3>
                    </div>
                  </div>

                  {/* Subject Status Pill */}
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {activeOutOfSlot ? (
                      <span className="bs-badge-danger text-[10px] font-bold px-2 py-0.5 rounded-full">
                        Hết slot (N{group.activeDraftSection?.nhom_to})
                      </span>
                    ) : hasDraftSwap ? (
                      <span className="bs-badge-info text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Đổi N{group.registeredSection?.nhom_to} → N{group.activeDraftSection?.nhom_to}
                      </span>
                    ) : hasDraftAdd ? (
                      <span className="bs-badge-primary text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Ướm thử N{group.activeDraftSection?.nhom_to}
                      </span>
                    ) : group.isMarkedDrop ? (
                      <span className="bs-badge-danger text-[10px] font-semibold px-2 py-0.5 rounded-full line-through">
                        Dự kiến hủy
                      </span>
                    ) : group.registeredSection ? (
                      <span className="bs-badge-success text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Đã ĐK N{group.registeredSection.nhom_to}
                      </span>
                    ) : null}

                    {group.activeDraftSection && group.sections.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onFocusSubject(isFocused ? null : group.subjectKey);
                        }}
                        className={`bs-btn text-[10px] font-medium px-1.5 py-0.5 flex items-center gap-1 cursor-pointer transition ${
                          isFocused
                            ? 'bg-purple-600 text-white'
                            : 'bs-alert-purple'
                        }`}
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        {isFocused ? 'Đang gợi ý giờ' : 'Đổi giờ trên TKB'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Sections List */}
                {isExpanded && (
                  <div className="bs-divider">
                    {group.sections.map((sec) => {
                      const isRegisteredSec = group.registeredSection?.id_to_hoc === sec.id_to_hoc;
                      const isActiveSec = group.activeDraftSection?.id_to_hoc === sec.id_to_hoc;
                      const isFull = sec.sl_cl <= 0;
                      const hasConflict = !isActiveSec && conflictSectionIds.has(sec.id_to_hoc);
                      const halfSpan = classifySectionHalf(sec, semesterTimeline);

                      return (
                        <div
                          key={sec.id_to_hoc}
                          onMouseEnter={() => onHoverSection(sec)}
                          onMouseLeave={() => onHoverSection(null)}
                          className={`px-2.5 py-2 transition text-xs ${
                            isActiveSec
                              ? isFull && !isRegisteredSec
                                ? 'bs-section-active-full'
                                : isRegisteredSec
                                  ? 'bs-section-active-reg'
                                  : 'bs-section-active-draft'
                              : 'bs-row-hover'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold">Nhóm {sec.nhom_to}</span>
                              {sec.to && <span className="bs-muted">Tổ {sec.to}</span>}
                              {sec.lop && (
                                <span className="bs-badge-neutral text-[11px] px-1.5 rounded">
                                  {sec.lop}
                                </span>
                              )}
                              {halfSpan === 'first_half' && (
                                <span className="bs-badge-info text-[10px] font-semibold px-1.5 py-0.5 rounded">
                                  Nửa đầu HK
                                </span>
                              )}
                              {halfSpan === 'second_half' && (
                                <span className="bs-badge-primary text-[10px] font-semibold px-1.5 py-0.5 rounded">
                                  Nửa sau HK
                                </span>
                              )}
                              {hasConflict && (
                                <span className="bs-badge-warning inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  Trùng TKB
                                </span>
                              )}
                            </div>

                            {/* Remaining Slots Badge */}
                            <span
                              className={`text-[11px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                                isFull
                                  ? 'bs-badge-danger'
                                  : sec.sl_cl <= 5
                                    ? 'bs-badge-warning'
                                    : 'bs-badge-success'
                              }`}
                            >
                              {isFull ? `Hết slot (0/${sec.sl_cp})` : `Còn ${sec.sl_cl}/${sec.sl_cp}`}
                            </span>
                          </div>

                          {/* Parsed Sessions Summary */}
                          <div className="mt-1.5 space-y-1">
                            {sec.sessions.length > 0 ? (
                              sec.sessions.map((s, idx) => (
                                <div key={idx} className="flex items-center gap-1.5 text-[11px] bs-muted flex-wrap">
                                  <CalendarClock className="w-3 h-3 opacity-70 shrink-0" />
                                  <span className="font-semibold" style={{ color: 'var(--bs-body-color)' }}>
                                    {DAY_LABELS[s.dayOfWeek] || s.dayLabel}
                                  </span>
                                  <span>
                                    Tiết {s.startPeriod}–{s.endPeriod}
                                  </span>
                                  {s.room && <span>· P.{s.room}</span>}
                                  {s.campus && (
                                    <span className="bs-badge-neutral text-[10px] font-semibold px-1 rounded">
                                      {s.campus}
                                    </span>
                                  )}
                                  {s.lecturer && <span className="truncate max-w-[150px]">· {s.lecturer}</span>}
                                </div>
                              ))
                            ) : (
                              <p className="text-[11px] bs-muted italic">
                                {sec.unparsedLines.join(' | ') || 'Chưa có lịch cụ thể'}
                              </p>
                            )}
                          </div>

                          {/* Section Action Row */}
                          <div className="mt-2 flex items-center justify-between gap-2">
                            {sec.gc_enable && !sec.enable && !isFull ? (
                              <span className="text-[10px] text-amber-500 truncate" title={sec.gc_enable}>
                                ⚠ {sec.gc_enable}
                              </span>
                            ) : (
                              <span className="text-[10px] bs-muted">
                                {isRegisteredSec ? 'Đang đăng ký trên cổng trường' : 'Di chuột để xem thử trên TKB'}
                              </span>
                            )}

                            <div className="flex items-center gap-1 shrink-0">
                              {isActiveSec ? (
                                <>
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1" style={{ color: 'var(--bs-success-text-emphasis)' }}>
                                    <Check className="w-3.5 h-3.5" />
                                    Trên TKB
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onRemoveSubject(group.subjectKey)}
                                    title={isRegisteredSec ? 'Đánh dấu hủy khỏi bản nháp' : 'Gỡ ướm thử'}
                                    className="bs-badge-danger bs-btn text-[11px] px-2 py-1 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    {isRegisteredSec ? 'Hủy môn' : 'Gỡ'}
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onSelectSection(sec)}
                                  className={`bs-btn text-[11px] font-semibold px-2.5 py-1 inline-flex items-center gap-1 transition cursor-pointer ${
                                    isFull ? 'bs-badge-danger' : 'bs-btn-primary'
                                  }`}
                                >
                                  <Eye className="w-3 h-3" />
                                  {group.registeredSection
                                    ? isFull
                                      ? 'Ướm đổi (Hết slot)'
                                      : 'Ướm đổi giờ'
                                    : isFull
                                      ? 'Ướm thử (Hết slot)'
                                      : 'Ướm thử'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
