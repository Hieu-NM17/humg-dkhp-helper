import type {
  CourseSection,
  DraftChoices,
  DraftDiffItem,
  RegisteredCourse,
  SemesterHalfFilter,
  SemesterTimeline,
  TimetableBlock,
  WatchedSlotItem,
} from '../types/dkmh';
import {
  classifySessionHalf,
  computeSemesterTimeline,
  sessionMatchesHalfFilter,
  sessionsOverlap,
} from './tkbParser';

export function getSubjectKey(item: { id_mon?: string; ma_mon: string }): string {
  return item.ma_mon || item.id_mon || '';
}

export interface EffectiveSelection {
  subjectKey: string;
  section: CourseSection;
  source: 'registered' | 'draft_add' | 'draft_swap';
  replacesSection?: CourseSection;
}

/**
 * Combines official registered courses with user's local draft choices
 * to produce the current Live Timetable state.
 */
export function computeEffectiveSelections(
  allSections: CourseSection[],
  registered: RegisteredCourse[],
  draftChoices: DraftChoices
): EffectiveSelection[] {
  const sectionById = new Map(allSections.map((s) => [s.id_to_hoc, s]));
  const regBySubject = new Map<string, RegisteredCourse>();
  for (const reg of registered) {
    regBySubject.set(getSubjectKey(reg.section), reg);
  }

  const result: EffectiveSelection[] = [];
  const handledSubjects = new Set<string>();

  // 1. Process all officially registered subjects
  for (const [subjectKey, reg] of regBySubject.entries()) {
    handledSubjects.add(subjectKey);
    if (Object.prototype.hasOwnProperty.call(draftChoices, subjectKey)) {
      const choiceId = draftChoices[subjectKey];
      if (choiceId === null) {
        // User marked to drop this subject in draft
        continue;
      }
      if (choiceId === reg.section.id_to_hoc) {
        result.push({ subjectKey, section: reg.section, source: 'registered' });
      } else {
        const replacement = sectionById.get(choiceId);
        if (replacement) {
          result.push({
            subjectKey,
            section: replacement,
            source: 'draft_swap',
            replacesSection: reg.section,
          });
        } else {
          result.push({ subjectKey, section: reg.section, source: 'registered' });
        }
      }
    } else {
      result.push({ subjectKey, section: reg.section, source: 'registered' });
    }
  }

  // 2. Process newly added / previewed subjects in draft
  for (const [subjectKey, choiceId] of Object.entries(draftChoices)) {
    if (handledSubjects.has(subjectKey) || !choiceId) continue;
    const sec = sectionById.get(choiceId);
    if (sec) {
      result.push({ subjectKey, section: sec, source: 'draft_add' });
    }
  }

  return result;
}

/**
 * Computes the exact list of changes between official server registrations
 * and the user's current Live Timetable draft for the Confirmation Modal.
 */
export function computeDraftDiff(
  allSections: CourseSection[],
  registered: RegisteredCourse[],
  draftChoices: DraftChoices
): DraftDiffItem[] {
  const sectionById = new Map(allSections.map((s) => [s.id_to_hoc, s]));
  const regBySubject = new Map<string, RegisteredCourse>();
  for (const reg of registered) {
    regBySubject.set(getSubjectKey(reg.section), reg);
  }

  const diffs: DraftDiffItem[] = [];

  for (const [subjectKey, choiceId] of Object.entries(draftChoices)) {
    const existingReg = regBySubject.get(subjectKey);

    if (choiceId === null) {
      if (existingReg) {
        diffs.push({
          type: 'drop',
          subjectKey,
          ma_mon: existingReg.section.ma_mon,
          ten_mon: existingReg.section.ten_mon,
          so_tc: existingReg.section.so_tc_num,
          previousSection: existingReg.section,
          isOutOfSlot: false,
          warning: !existingReg.enable_xoa
            ? existingReg.dien_giai_enable_xoa || 'Hệ thống trường đang khóa thao tác hủy môn này.'
            : undefined,
        });
      }
      continue;
    }

    if (existingReg && existingReg.section.id_to_hoc === choiceId) {
      continue; // No actual change
    }

    const target = sectionById.get(choiceId);
    if (!target) continue;

    const isOutOfSlot = target.sl_cl <= 0;

    if (existingReg) {
      diffs.push({
        type: isOutOfSlot ? 'watch_swap' : 'swap',
        subjectKey,
        ma_mon: target.ma_mon,
        ten_mon: target.ten_mon,
        so_tc: target.so_tc_num,
        targetSection: target,
        previousSection: existingReg.section,
        isOutOfSlot,
        warning: isOutOfSlot
          ? 'Lớp mục tiêu đã hết slot. Lớp hiện tại của bạn sẽ được GIỮ NGUYÊN trên hệ thống trường cho tới khi có chỗ trống.'
          : !target.enable && target.gc_enable
            ? target.gc_enable
            : undefined,
      });
    } else {
      diffs.push({
        type: isOutOfSlot ? 'watch_add' : 'add',
        subjectKey,
        ma_mon: target.ma_mon,
        ten_mon: target.ten_mon,
        so_tc: target.so_tc_num,
        targetSection: target,
        isOutOfSlot,
        warning: isOutOfSlot
          ? 'Lớp đã hết slot — cần duy trì theo dõi để đăng ký khi có chỗ khả dụng.'
          : !target.enable && target.gc_enable
            ? target.gc_enable
            : undefined,
      });
    }
  }

  return diffs;
}

/**
 * Builds visual blocks for the Live Timetable grid, including:
 * - Active registered / previewed / swapped / out-of-slot blocks
 * - Ghost alternative time-slot blocks when the user selects a subject on the grid
 * - Hover preview block when hovering over a course section in the left sidebar
 * - Overlap / conflict metadata
 */
export function buildTimetableBlocks(params: {
  allSections: CourseSection[];
  registered: RegisteredCourse[];
  draftChoices: DraftChoices;
  focusedSubjectKey: string | null;
  hoveredSection: CourseSection | null;
  watchedItems: WatchedSlotItem[];
  semesterHalf?: SemesterHalfFilter;
  timeline?: SemesterTimeline;
}): {
  blocks: TimetableBlock[];
  totalCredits: number;
  conflictCount: number;
  outOfSlotCount: number;
  firstHalfOnlyCount: number;
  secondHalfOnlyCount: number;
} {
  const {
    allSections,
    registered,
    draftChoices,
    focusedSubjectKey,
    hoveredSection,
    watchedItems,
    semesterHalf = 'all',
  } = params;
  const timeline = params.timeline ?? computeSemesterTimeline(allSections);

  const watchedIdSet = new Set(
    watchedItems
      .filter((w) => w.status === 'watching' || w.status === 'available_waiting_confirm' || w.status === 'registering')
      .map((w) => w.id_to_hoc)
  );

  const effective = computeEffectiveSelections(allSections, registered, draftChoices);
  const allActiveBlocks: TimetableBlock[] = [];
  let totalCredits = 0;
  let outOfSlotCount = 0;
  const firstHalfSubjects = new Set<string>();
  const secondHalfSubjects = new Set<string>();

  for (const sel of effective) {
    totalCredits += sel.section.so_tc_num;
    const isOutOfSlot = sel.source !== 'registered' && sel.section.sl_cl <= 0;
    if (isOutOfSlot) outOfSlotCount++;

    const kind: TimetableBlock['kind'] = isOutOfSlot
      ? 'out_of_slot'
      : sel.source === 'registered'
        ? 'registered'
        : sel.source === 'draft_swap'
          ? 'preview_swap'
          : 'preview_add';

    for (let idx = 0; idx < sel.section.sessions.length; idx++) {
      const session = sel.section.sessions[idx];
      const halfSpan = classifySessionHalf(session, timeline);
      if (halfSpan === 'first_half') firstHalfSubjects.add(sel.subjectKey);
      if (halfSpan === 'second_half') secondHalfSubjects.add(sel.subjectKey);

      allActiveBlocks.push({
        key: `${sel.section.id_to_hoc}-${idx}`,
        section: sel.section,
        session,
        kind,
        halfSpan,
        hasConflict: false,
        conflictWithTitles: [],
        isSelectedSubject: focusedSubjectKey === sel.subjectKey,
        isWatched: watchedIdSet.has(sel.section.id_to_hoc),
        replacesSection: sel.replacesSection,
      });
    }
  }

  // Pairwise conflict detection across all active blocks (respects date/week non-overlap!)
  const conflictPairs = new Set<string>();
  for (let i = 0; i < allActiveBlocks.length; i++) {
    for (let j = i + 1; j < allActiveBlocks.length; j++) {
      const a = allActiveBlocks[i];
      const b = allActiveBlocks[j];
      if (a.section.id_to_hoc === b.section.id_to_hoc) continue;
      if (sessionsOverlap(a.session, b.session)) {
        a.hasConflict = true;
        b.hasConflict = true;
        if (!a.conflictWithTitles.includes(b.section.ten_mon)) {
          a.conflictWithTitles.push(b.section.ten_mon);
        }
        if (!b.conflictWithTitles.includes(a.section.ten_mon)) {
          b.conflictWithTitles.push(a.section.ten_mon);
        }
        conflictPairs.add([a.section.id_to_hoc, b.section.id_to_hoc].sort().join('|'));
      }
    }
  }

  // Filter visible active blocks by the selected semester half
  const visibleBlocks: TimetableBlock[] = allActiveBlocks.filter((b) =>
    sessionMatchesHalfFilter(b.halfSpan, semesterHalf)
  );

  // Add ghost alternative slots when a subject is focused on the timetable
  if (focusedSubjectKey) {
    const activeForSubject = effective.find((e) => e.subjectKey === focusedSubjectKey);
    const activeSectionId = activeForSubject?.section.id_to_hoc;
    const alternatives = allSections.filter(
      (sec) => getSubjectKey(sec) === focusedSubjectKey && sec.id_to_hoc !== activeSectionId
    );
    const otherActiveBlocks = allActiveBlocks.filter(
      (b) => getSubjectKey(b.section) !== focusedSubjectKey
    );

    for (const alt of alternatives) {
      for (let idx = 0; idx < alt.sessions.length; idx++) {
        const session = alt.sessions[idx];
        const halfSpan = classifySessionHalf(session, timeline);
        if (!sessionMatchesHalfFilter(halfSpan, semesterHalf)) continue;
        const conflicts = otherActiveBlocks
          .filter((ob) => sessionsOverlap(session, ob.session))
          .map((ob) => ob.section.ten_mon);
        visibleBlocks.push({
          key: `ghost-${alt.id_to_hoc}-${idx}`,
          section: alt,
          session,
          kind: 'ghost_alternative',
          halfSpan,
          hasConflict: conflicts.length > 0,
          conflictWithTitles: [...new Set(conflicts)],
          isSelectedSubject: true,
          isWatched: watchedIdSet.has(alt.id_to_hoc),
        });
      }
    }
  }

  // Add temporary hover preview from left course list (if not already on grid)
  if (
    hoveredSection &&
    !effective.some((e) => e.section.id_to_hoc === hoveredSection.id_to_hoc) &&
    (!focusedSubjectKey || getSubjectKey(hoveredSection) !== focusedSubjectKey)
  ) {
    const hoveredSubjectKey = getSubjectKey(hoveredSection);
    const otherActiveBlocks = allActiveBlocks.filter(
      (b) => getSubjectKey(b.section) !== hoveredSubjectKey
    );
    for (let idx = 0; idx < hoveredSection.sessions.length; idx++) {
      const session = hoveredSection.sessions[idx];
      const halfSpan = classifySessionHalf(session, timeline);
      if (!sessionMatchesHalfFilter(halfSpan, semesterHalf)) continue;
      const conflicts = otherActiveBlocks
        .filter((ob) => sessionsOverlap(session, ob.session))
        .map((ob) => ob.section.ten_mon);
      visibleBlocks.push({
        key: `hover-${hoveredSection.id_to_hoc}-${idx}`,
        section: hoveredSection,
        session,
        kind: 'hover_preview',
        halfSpan,
        hasConflict: conflicts.length > 0,
        conflictWithTitles: [...new Set(conflicts)],
        isSelectedSubject: false,
        isWatched: false,
      });
    }
  }

  return {
    blocks: visibleBlocks,
    totalCredits,
    conflictCount: conflictPairs.size,
    outOfSlotCount,
    firstHalfOnlyCount: firstHalfSubjects.size,
    secondHalfOnlyCount: secondHalfSubjects.size,
  };
}
