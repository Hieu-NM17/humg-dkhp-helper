import React, { useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  BellRing,
  CalendarRange,
  Clock,
  Layers,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  CourseSection,
  SemesterHalfFilter,
  SemesterTimeline,
  TimetableBlock,
} from '../types/dkmh';
import { DAY_LABELS, HUMG_PERIOD_TIMES } from '../lib/tkbParser';
import { getSubjectKey } from '../lib/draftEngine';

interface LiveTimetableProps {
  blocks: TimetableBlock[];
  allSections: CourseSection[];
  focusedSubjectKey: string | null;
  outOfSlotCount: number;
  conflictCount: number;
  semesterHalf: SemesterHalfFilter;
  semesterTimeline: SemesterTimeline;
  firstHalfOnlyCount: number;
  secondHalfOnlyCount: number;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onChangeSemesterHalf: (half: SemesterHalfFilter) => void;
  onFocusSubject: (subjectKey: string | null) => void;
  onSwapToSection: (section: CourseSection) => void;
  onRemoveSubject: (subjectKey: string) => void;
}

const ROW_HEIGHT = 54; // px per period (gives room for course title + lecturer + room/status)

interface LaidOutBlock {
  block: TimetableBlock;
  colIndex: number;
  colCount: number;
}

function layoutDayBlocks(dayBlocks: TimetableBlock[]): LaidOutBlock[] {
  if (dayBlocks.length === 0) return [];
  const sorted = [...dayBlocks].sort((a, b) => {
    if (a.session.startPeriod !== b.session.startPeriod) {
      return a.session.startPeriod - b.session.startPeriod;
    }
    return b.session.periodCount - a.session.periodCount;
  });

  // Cluster overlapping blocks so each cluster divides horizontal width cleanly
  const clusters: TimetableBlock[][] = [];
  for (const blk of sorted) {
    const lastCluster = clusters[clusters.length - 1];
    if (!lastCluster) {
      clusters.push([blk]);
      continue;
    }
    const maxEnd = Math.max(...lastCluster.map((b) => b.session.endPeriod));
    if (blk.session.startPeriod <= maxEnd) {
      lastCluster.push(blk);
    } else {
      clusters.push([blk]);
    }
  }

  const laidOut: LaidOutBlock[] = [];
  for (const cluster of clusters) {
    const cols: TimetableBlock[][] = [];
    for (const blk of cluster) {
      let placed = false;
      for (const col of cols) {
        const lastInCol = col[col.length - 1];
        if (lastInCol.session.endPeriod < blk.session.startPeriod) {
          col.push(blk);
          placed = true;
          break;
        }
      }
      if (!placed) {
        cols.push([blk]);
      }
    }
    const colCount = cols.length;
    cols.forEach((col, colIndex) => {
      col.forEach((block) => {
        laidOut.push({ block, colIndex, colCount });
      });
    });
  }

  return laidOut;
}

export const LiveTimetable: React.FC<LiveTimetableProps> = ({
  blocks,
  allSections,
  focusedSubjectKey,
  outOfSlotCount,
  conflictCount,
  semesterHalf,
  semesterTimeline,
  firstHalfOnlyCount,
  secondHalfOnlyCount,
  sidebarOpen,
  onToggleSidebar,
  onChangeSemesterHalf,
  onFocusSubject,
  onSwapToSection,
  onRemoveSubject,
}) => {
  const hasSunday = useMemo(
    () => blocks.some((b) => b.session.dayOfWeek === 8),
    [blocks]
  );
  const days = hasSunday ? [2, 3, 4, 5, 6, 7, 8] : [2, 3, 4, 5, 6, 7];

  const maxPeriod = useMemo(() => {
    const highest = blocks.reduce((acc, b) => Math.max(acc, b.session.endPeriod), 10);
    return Math.max(10, Math.min(15, highest));
  }, [blocks]);

  const periods = useMemo(
    () => Array.from({ length: maxPeriod }, (_, i) => i + 1),
    [maxPeriod]
  );

  const blocksByDay = useMemo(() => {
    const map = new Map<number, LaidOutBlock[]>();
    for (const d of days) {
      const dayItems = blocks.filter((b) => b.session.dayOfWeek === d);
      map.set(d, layoutDayBlocks(dayItems));
    }
    return map;
  }, [blocks, days]);

  const focusedSubjectInfo = useMemo(() => {
    if (!focusedSubjectKey) return null;
    const matches = allSections.filter((s) => getSubjectKey(s) === focusedSubjectKey);
    if (matches.length === 0) return null;
    return {
      ma_mon: matches[0].ma_mon,
      ten_mon: matches[0].ten_mon,
      totalGroups: matches.length,
    };
  }, [focusedSubjectKey, allSections]);

  const unparsedActiveSections = useMemo(() => {
    const seen = new Set<string>();
    const list: CourseSection[] = [];
    for (const b of blocks) {
      if (b.kind === 'ghost_alternative' || b.kind === 'hover_preview') continue;
      if (b.section.unparsedLines.length > 0 && !seen.has(b.section.id_to_hoc)) {
        seen.add(b.section.id_to_hoc);
        list.push(b.section);
      }
    }
    return list;
  }, [blocks]);

  return (
    <section className="bs-surface-tertiary flex flex-col h-full min-w-0">
      {/* Legend & Semester Half Switcher Strip */}
      <div className="bs-surface px-4 py-2.5 border-b flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2.5 flex-wrap text-xs">
          <button
            type="button"
            onClick={onToggleSidebar}
            title={
              sidebarOpen
                ? 'Ẩn danh sách học phần để mở rộng Thời khóa biểu'
                : 'Hiện lại danh sách học phần'
            }
            className={`bs-btn px-2.5 py-1 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
              sidebarOpen ? 'bs-btn-outline' : 'bs-btn-primary'
            }`}
          >
            {sidebarOpen ? (
              <>
                <PanelLeftClose className="w-3.5 h-3.5" />
                Ẩn DS học phần
              </>
            ) : (
              <>
                <PanelLeftOpen className="w-3.5 h-3.5" />
                Hiện DS học phần
              </>
            )}
          </button>

          <div className="h-3.5 w-px bs-border border-l" />

          <span className="font-bold flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-blue-500" />
            Thời khóa biểu Live
          </span>
          <div className="h-3.5 w-px bs-border border-l" />
          <span className="inline-flex items-center gap-1.5 bs-muted">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
            Đã ĐK
          </span>
          <span className="inline-flex items-center gap-1.5 bs-muted">
            <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 border border-dashed border-blue-400 inline-block" />
            Ướm thử
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--bs-danger)' }}>
            <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
            Hết slot
          </span>
          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--bs-purple-text-emphasis)' }}>
            <span className="w-2.5 h-2.5 rounded-xs border border-dashed inline-block" style={{ backgroundColor: 'var(--bs-purple-bg-subtle)', borderColor: 'var(--bs-purple)' }} />
            Gợi ý giờ
          </span>
        </div>

        {/* Fast Semester-Half Switcher */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <div
            className="bs-pill-group inline-flex items-center p-0.5 text-[11px]"
            title="Chuyển nhanh chế độ xem Cả học kỳ, Nửa đầu hoặc Nửa sau học kỳ"
          >
            <CalendarRange className="w-3.5 h-3.5 bs-muted ml-1.5 mr-1 shrink-0" />
            <button
              type="button"
              onClick={() => onChangeSemesterHalf('all')}
              className={`bs-btn px-2 py-1 font-semibold transition cursor-pointer ${
                semesterHalf === 'all'
                  ? 'bs-btn-primary shadow-2xs'
                  : 'bs-muted hover:opacity-100'
              }`}
            >
              Cả kỳ
            </button>
            <button
              type="button"
              onClick={() => onChangeSemesterHalf('first_half')}
              className={`bs-btn px-2 py-1 font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
                semesterHalf === 'first_half'
                  ? 'bg-teal-600 text-white shadow-2xs'
                  : 'bs-muted hover:opacity-100'
              }`}
            >
              <span>Nửa đầu</span>
              {semesterTimeline.hasSplitData && (
                <span className="text-[10px] opacity-85">({semesterTimeline.firstHalfLabel})</span>
              )}
              {firstHalfOnlyCount > 0 && (
                <span
                  className={`text-[9.5px] px-1 rounded-full font-bold ${
                    semesterHalf === 'first_half'
                      ? 'bg-white/25 text-white'
                      : 'bs-badge-info'
                  }`}
                >
                  {firstHalfOnlyCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onChangeSemesterHalf('second_half')}
              className={`bs-btn px-2 py-1 font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
                semesterHalf === 'second_half'
                  ? 'bs-btn-primary shadow-2xs'
                  : 'bs-muted hover:opacity-100'
              }`}
            >
              <span>Nửa sau</span>
              {semesterTimeline.hasSplitData && (
                <span className="text-[10px] opacity-85">({semesterTimeline.secondHalfLabel})</span>
              )}
              {secondHalfOnlyCount > 0 && (
                <span
                  className={`text-[9.5px] px-1 rounded-full font-bold ${
                    semesterHalf === 'second_half'
                      ? 'bg-white/25 text-white'
                      : 'bs-badge-primary'
                  }`}
                >
                  {secondHalfOnlyCount}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onChangeSemesterHalf(semesterHalf === 'first_half' ? 'second_half' : 'first_half')
            }
            title="Chuyển nhanh qua lại giữa Nửa đầu và Nửa sau học kỳ"
            className="bs-btn-outline text-[11px] px-2 py-1 font-semibold inline-flex items-center gap-1 cursor-pointer transition"
          >
            <ArrowLeftRight className="w-3 h-3 text-blue-500" />
            {semesterHalf === 'first_half' ? 'Sang nửa sau' : 'Sang nửa đầu'}
          </button>
        </div>
      </div>

      {/* Contextual Alert Banners */}
      <div className="px-4 pt-2.5 space-y-2 empty:hidden">
        {outOfSlotCount > 0 && (
          <div className="bs-alert-danger flex items-start gap-2.5 px-3 py-2 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--bs-danger)' }} />
            <div className="leading-relaxed">
              <span className="font-bold">Cảnh báo hết slot ({outOfSlotCount} học phần báo đỏ): </span>
              Khung thời gian bạn chọn hiện đã đủ sĩ số. Nếu muốn giữ nguyên lịch này, khi bấm{' '}
              <strong>Xác nhận & Đăng ký</strong> bạn cần duy trì mở tab để hệ thống theo dõi và thông báo (hoặc tự đăng ký theo ủy quyền) ngay khi có slot khả dụng.
            </div>
          </div>
        )}

        {conflictCount > 0 && (
          <div className="bs-alert-warning flex items-center gap-2 px-3 py-2 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: 'var(--bs-warning)' }} />
            <span>
              Phát hiện <strong>{conflictCount} cặp học phần bị trùng tiết</strong> trên thời khóa biểu dự kiến. Hãy bấm vào môn bị trùng để chọn khung giờ khác.
            </span>
          </div>
        )}

        {focusedSubjectInfo && (
          <div className="bs-alert-purple flex items-center justify-between gap-2 px-3 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--bs-purple)' }} />
              <span className="truncate">
                Đang hiển thị <strong>{Math.max(0, focusedSubjectInfo.totalGroups - 1)} khung giờ thay thế</strong> cho{' '}
                <strong>
                  {focusedSubjectInfo.ten_mon} ({focusedSubjectInfo.ma_mon})
                </strong>{' '}
                — bấm vào khối gợi ý nét đứt màu tím trên lưới để đổi ngay.
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onRemoveSubject(focusedSubjectKey!);
                  onFocusSubject(null);
                }}
                className="bs-badge-danger bs-btn px-2 py-1 font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Gỡ môn
              </button>
              <button
                type="button"
                onClick={() => onFocusSubject(null)}
                className="bs-btn px-2 py-1 bg-purple-600 text-white hover:bg-purple-700 font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3 h-3" />
                Xong
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Timetable Grid */}
      <div className="flex-1 overflow-auto humg-scroll p-3">
        <div className="bs-card min-w-[680px] shadow-2xs overflow-hidden">
          {/* Day Headers */}
          <div
            className="bs-card-header grid sticky top-0 z-20"
            style={{ gridTemplateColumns: `88px repeat(${days.length}, minmax(0, 1fr))` }}
          >
            <div className="px-2 py-2.5 text-[11px] font-bold bs-muted text-center border-r bs-border flex items-center justify-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Tiết
            </div>
            {days.map((day) => (
              <div
                key={day}
                className="px-2 py-2.5 text-xs font-bold text-center border-r last:border-r-0 bs-border"
              >
                {DAY_LABELS[day]}
              </div>
            ))}
          </div>

          {/* Grid Body */}
          <div
            className="grid relative"
            style={{
              gridTemplateColumns: `88px repeat(${days.length}, minmax(0, 1fr))`,
              height: `${periods.length * ROW_HEIGHT}px`,
            }}
          >
            {/* Period Axis Column */}
            <div className="bs-surface-tertiary border-r bs-border">
              {periods.map((p) => {
                const time = HUMG_PERIOD_TIMES[p];
                const isBreakAfter = p === 5 || p === 10;
                return (
                  <div
                    key={p}
                    style={{ height: `${ROW_HEIGHT}px` }}
                    title={time ? `Tiết ${p}: ${time.start} – ${time.end} (50p học, 10p nghỉ)` : `Tiết ${p}`}
                    className={`px-1 flex flex-col justify-center items-center text-center ${
                      isBreakAfter ? 'bs-grid-line-break' : 'bs-grid-line'
                    }`}
                  >
                    <span className="text-[11px] font-bold leading-tight">Tiết {p}</span>
                    {time && (
                      <span className="text-[9.5px] bs-muted leading-tight">
                        {time.start}–{time.end}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Day Columns */}
            {days.map((day) => {
              const laidOut = blocksByDay.get(day) || [];
              return (
                <div
                  key={day}
                  className="relative border-r last:border-r-0 bs-border"
                  style={{ height: `${periods.length * ROW_HEIGHT}px` }}
                >
                  {/* Background Period Lines */}
                  {periods.map((p) => {
                    const isBreakAfter = p === 5 || p === 10;
                    return (
                      <div
                        key={p}
                        style={{ height: `${ROW_HEIGHT}px` }}
                        className={isBreakAfter ? 'bs-grid-line-break' : 'bs-grid-line'}
                      />
                    );
                  })}

                  {/* Positioned Course Blocks */}
                  {laidOut.map(({ block, colIndex, colCount }) => {
                    const top = (block.session.startPeriod - 1) * ROW_HEIGHT + 2;
                    const height = block.session.periodCount * ROW_HEIGHT - 4;
                    const widthPct = 100 / colCount;
                    const leftPct = colIndex * widthPct;

                    const isGhost = block.kind === 'ghost_alternative';
                    const isHover = block.kind === 'hover_preview';
                    const isOutOfSlot = block.kind === 'out_of_slot';
                    const isGhostFull = isGhost && block.section.sl_cl <= 0;

                    let cardClasses = '';
                    if (isHover) {
                      cardClasses = block.hasConflict
                        ? 'bs-alert-warning border-2 border-dashed z-30 pointer-events-none'
                        : 'bs-block-hover z-30 pointer-events-none';
                    } else if (isGhost) {
                      cardClasses = isGhostFull
                        ? 'bs-block-ghost-full z-20 cursor-pointer shadow-xs hover:opacity-95'
                        : block.hasConflict
                          ? 'bs-alert-warning border-2 border-dashed z-20 cursor-pointer'
                          : 'bs-block-ghost z-20 cursor-pointer shadow-xs hover:scale-[1.01]';
                    } else if (isOutOfSlot) {
                      cardClasses = 'bs-block-full humg-pulse-red z-10 cursor-pointer';
                    } else if (block.kind === 'registered') {
                      cardClasses = block.isSelectedSubject
                        ? 'bs-block-registered ring-2 ring-purple-500/75 z-10 cursor-pointer'
                        : 'bs-block-registered z-10 cursor-pointer hover:brightness-95';
                    } else if (block.kind === 'preview_swap') {
                      cardClasses = block.isSelectedSubject
                        ? 'bs-block-swap ring-2 ring-purple-500/75 z-10 cursor-pointer'
                        : 'bs-block-swap z-10 cursor-pointer hover:brightness-95';
                    } else {
                      cardClasses = block.isSelectedSubject
                        ? 'bs-block-preview ring-2 ring-purple-500/75 z-10 cursor-pointer'
                        : 'bs-block-preview z-10 cursor-pointer hover:brightness-95';
                    }

                    const handleClick = () => {
                      if (isHover) return;
                      if (isGhost) {
                        onSwapToSection(block.section);
                        return;
                      }
                      const subjectKey = getSubjectKey(block.section);
                      onFocusSubject(focusedSubjectKey === subjectKey ? null : subjectKey);
                    };

                    return (
                      <div
                        key={block.key}
                        onClick={handleClick}
                        style={{
                          top: `${top}px`,
                          height: `${height}px`,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                        }}
                        title={`${block.section.ten_mon} (${block.section.ma_mon} - Nhóm ${block.section.nhom_to})\nTiết ${block.session.startPeriod}–${block.session.endPeriod}${block.session.room ? ` · P.${block.session.room}` : ''}${block.session.campus ? ` · ${block.session.campus}` : ''}\n${block.session.lecturer ? `GV: ${block.session.lecturer}\n` : ''}${block.session.weeksText ? `Đợt học: ${block.session.weeksText}\n` : ''}Còn lại: ${block.section.sl_cl}/${block.section.sl_cp}`}
                        className={`absolute rounded-lg px-1.5 py-1 overflow-hidden transition-all flex flex-col justify-between ${cardClasses}`}
                      >
                        <div className="min-w-0">
                          {/* Top Tag Row */}
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold uppercase tracking-tight truncate">
                              {isGhost
                                ? `⇄ Đổi N${block.section.nhom_to}`
                                : isHover
                                  ? `Xem thử N${block.section.nhom_to}`
                                  : `N${block.section.nhom_to} · ${block.section.ma_mon}`}
                            </span>

                            {isOutOfSlot ? (
                              <span className="shrink-0 inline-flex items-center gap-0.5 text-[9px] font-extrabold px-1 py-0.2 rounded bg-red-600 text-white">
                                <BellRing className="w-2.5 h-2.5" />
                                HẾT SLOT
                              </span>
                            ) : isGhost ? (
                              <span
                                className={`shrink-0 text-[9px] font-bold px-1 rounded ${
                                  isGhostFull
                                    ? 'bg-red-600 text-white'
                                    : 'bg-purple-600 text-white'
                                }`}
                              >
                                {isGhostFull ? '0 chỗ' : `+${block.section.sl_cl}`}
                              </span>
                            ) : block.hasConflict ? (
                              <span className="shrink-0 text-[9px] font-bold px-1 rounded bg-amber-500 text-white">
                                Trùng!
                              </span>
                            ) : block.session.periodCount < 2 && block.session.campus ? (
                              <span
                                className="shrink-0 inline-flex items-center gap-0.5 text-[9px] font-bold px-1 rounded bs-badge-neutral"
                                title={`Cơ sở học: ${block.session.campus}`}
                              >
                                <MapPin className="w-2.5 h-2.5 shrink-0" />
                                {block.session.campus}
                              </span>
                            ) : null}
                          </div>

                          {/* Course Name */}
                          <div className="text-[11.5px] font-bold leading-tight mt-0.5 line-clamp-2">
                            {block.section.ten_mon}
                          </div>

                          {/* Lecturer Name */}
                          {block.session.lecturer && (
                            <div
                              className="text-[10px] opacity-85 mt-0.5 flex items-center gap-1 truncate"
                              title={`Giảng viên: ${block.session.lecturer}`}
                            >
                              <User className="w-2.5 h-2.5 shrink-0 opacity-80" />
                              <span className="truncate">{block.session.lecturer}</span>
                            </div>
                          )}

                          {/* Campus & Room Row */}
                          {block.session.periodCount >= 2 && (block.session.campus || block.session.room) && (
                            <div
                              className="text-[10px] opacity-90 mt-0.5 flex items-center gap-1 min-w-0"
                              title={`${block.session.campus ? `Cơ sở: ${block.session.campus}` : ''}${block.session.campus && block.session.room ? ' · ' : ''}${block.session.room ? `Phòng: ${block.session.room}` : ''}`}
                            >
                              {block.session.campus && (
                                <span className="shrink-0 inline-flex items-center gap-0.5 text-[9px] font-bold px-1 rounded bs-badge-neutral">
                                  <MapPin className="w-2.5 h-2.5 shrink-0" />
                                  {block.session.campus}
                                </span>
                              )}
                              {block.session.room && (
                                <span className="truncate font-medium">P.{block.session.room}</span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Bottom Metadata */}
                        {block.session.periodCount >= 2 && (
                          <div className="text-[10px] opacity-90 truncate mt-0.5 flex items-center justify-between gap-1">
                            <span className="truncate flex items-center gap-1 min-w-0">
                              {block.halfSpan === 'first_half' && (
                                <span className="shrink-0 text-[9px] font-bold px-1 rounded bs-badge-info">
                                  Nửa đầu
                                </span>
                              )}
                              {block.halfSpan === 'second_half' && (
                                <span className="shrink-0 text-[9px] font-bold px-1 rounded bs-badge-primary">
                                  Nửa sau
                                </span>
                              )}
                              {!block.session.room && !block.session.campus && (
                                <span className="truncate">
                                  T{block.session.startPeriod}-{block.session.endPeriod}
                                </span>
                              )}
                            </span>
                            {!isGhost && !isHover && (
                              <span className="shrink-0 font-semibold">
                                {block.kind === 'registered'
                                  ? '✓ Đã ĐK'
                                  : isOutOfSlot
                                    ? block.isWatched
                                      ? 'Đang canh'
                                      : 'Chờ canh'
                                    : block.kind === 'preview_swap'
                                      ? 'Đổi giờ'
                                      : 'Ướm thử'}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* Unparsed / Flexible Schedule Lines Footer */}
        {unparsedActiveSections.length > 0 && (
          <div className="mt-3 p-3 bs-card text-xs bs-muted">
            <div className="font-semibold mb-1" style={{ color: 'var(--bs-body-color)' }}>
              Học phần có lịch đặc biệt / chưa phân tích được khung tiết:
            </div>
            <ul className="list-disc pl-4 space-y-0.5">
              {unparsedActiveSections.map((sec) => (
                <li key={sec.id_to_hoc}>
                  <strong>
                    {sec.ten_mon} (N{sec.nhom_to})
                  </strong>
                  : {sec.unparsedLines.join(' · ')}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
};
