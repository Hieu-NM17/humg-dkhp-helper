import type {
  CourseSection,
  DraftChoices,
  RegisteredCourse,
  TimetableTemplate,
  TimetableTemplateItem,
} from '../types/dkmh';
import { computeEffectiveSelections, getSubjectKey } from './draftEngine';
import { sectionsConflict } from './tkbParser';

export function buildShareableTemplate(params: {
  allSections: CourseSection[];
  registered: RegisteredCourse[];
  draftChoices: DraftChoices;
  hocKy?: string;
}): TimetableTemplate {
  const effective = computeEffectiveSelections(
    params.allSections,
    params.registered,
    params.draftChoices
  );
  return {
    type: 'humg-tkb-template',
    version: 1,
    hocKy: params.hocKy,
    exportedAt: new Date().toISOString(),
    items: effective.map((sel) => ({
      ma_mon: sel.section.ma_mon,
      ten_mon: sel.section.ten_mon,
      id_to_hoc: sel.section.id_to_hoc,
      nhom_to: sel.section.nhom_to,
      to: sel.section.to || undefined,
    })),
  };
}

export function parseTimetableTemplateInput(raw: string): {
  template?: TimetableTemplate;
  error?: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { error: 'Vui lòng dán nội dung mẫu thời khóa biểu (JSON).' };
  }
  try {
    const parsed = JSON.parse(trimmed);
    let rawItems: unknown[] | null = null;
    let hocKy: string | undefined;

    if (Array.isArray(parsed)) {
      rawItems = parsed;
    } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.items)) {
      rawItems = parsed.items;
      if (typeof parsed.hocKy === 'string') hocKy = parsed.hocKy;
    }

    if (!rawItems || rawItems.length === 0) {
      return { error: 'Mẫu thời khóa biểu không chứa học phần nào.' };
    }

    const items: TimetableTemplateItem[] = [];
    for (const item of rawItems) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const ma_mon = String(obj.ma_mon || '').trim();
      const nhom_to = String(obj.nhom_to || '').trim();
      const id_to_hoc = obj.id_to_hoc ? String(obj.id_to_hoc).trim() : undefined;
      if (!ma_mon && !id_to_hoc) continue;
      items.push({
        ma_mon,
        ten_mon: obj.ten_mon ? String(obj.ten_mon) : undefined,
        id_to_hoc,
        nhom_to,
        to: obj.to ? String(obj.to) : undefined,
      });
    }

    if (items.length === 0) {
      return { error: 'Không tìm thấy học phần hợp lệ (cần có ma_mon và nhom_to hoặc id_to_hoc).' };
    }

    return {
      template: {
        type: 'humg-tkb-template',
        version: 1,
        hocKy,
        exportedAt:
          parsed && typeof parsed === 'object' && typeof parsed.exportedAt === 'string'
            ? parsed.exportedAt
            : new Date().toISOString(),
        items,
      },
    };
  } catch {
    return { error: 'Định dạng JSON không hợp lệ. Hãy sao chép nguyên văn mẫu TKB.' };
  }
}

export interface TemplateSwapItem {
  subjectKey: string;
  currentSection: CourseSection;
  targetSection: CourseSection;
  isOutOfSlot: boolean;
}

export interface TemplateExtraItem {
  subjectKey: string;
  targetSection: CourseSection;
  isOutOfSlot: boolean;
}

export interface PartialApplyConflict {
  availableTarget: CourseSection;
  blockingCourse: CourseSection;
  blockingFullSwapTarget?: CourseSection;
}

export type TemplateImportScenario =
  | 'identical'
  | 'ready_all_available'
  | 'partial_conflict_needs_bundle_watch'
  | 'partial_no_conflict_optional_watch'
  | 'only_full_courses_to_watch'
  | 'no_changes_selected';

export interface TemplateImportAnalysis {
  scenario: TemplateImportScenario;
  isIdentical: boolean;
  unchangedItems: CourseSection[];
  swapItems: TemplateSwapItem[];
  extraItems: TemplateExtraItem[];
  unmatchedItems: TimetableTemplateItem[];
  /** Selected targets (all swaps + checked extras) */
  selectedAvailableTargets: CourseSection[];
  selectedFullTargets: Array<{
    subjectKey: string;
    targetSection: CourseSection;
    currentSection?: CourseSection;
  }>;
  /** Conflicts that WOULD happen if we applied availableTargets while keeping old slots of full swaps */
  partialConflicts: PartialApplyConflict[];
  /** Conflicts with untouched current subjects even if the whole template were applied */
  otherConflicts: Array<{ target: CourseSection; conflictWith: CourseSection }>;
}

function matchTemplateItemToSection(
  item: TimetableTemplateItem,
  allSections: CourseSection[]
): CourseSection | null {
  if (item.id_to_hoc) {
    const exact = allSections.find((s) => s.id_to_hoc === item.id_to_hoc);
    if (exact) return exact;
  }
  const maNorm = item.ma_mon.toLowerCase();
  const nhomNorm = item.nhom_to.toLowerCase();
  const toNorm = (item.to || '').toLowerCase();

  const byMaNhomTo = allSections.find(
    (s) =>
      s.ma_mon.toLowerCase() === maNorm &&
      s.nhom_to.toLowerCase() === nhomNorm &&
      (!toNorm || (s.to || '').toLowerCase() === toNorm)
  );
  if (byMaNhomTo) return byMaNhomTo;

  return (
    allSections.find(
      (s) => s.ma_mon.toLowerCase() === maNorm && s.nhom_to.toLowerCase() === nhomNorm
    ) || null
  );
}

/**
 * Analyzes an imported TKB template against the user's current schedule and
 * computes whether applying available changes partially would cause a conflict
 * with unswapped out-of-slot courses.
 */
export function analyzeTemplateImport(params: {
  template: TimetableTemplate;
  allSections: CourseSection[];
  registered: RegisteredCourse[];
  draftChoices: DraftChoices;
  /** Subject keys of `extraItems` the user opted to register */
  selectedExtraKeys: Record<string, boolean>;
}): TemplateImportAnalysis {
  const { template, allSections, registered, draftChoices, selectedExtraKeys } = params;

  const currentEffective = computeEffectiveSelections(allSections, registered, draftChoices);
  const currentBySubject = new Map<string, CourseSection>();
  for (const sel of currentEffective) {
    currentBySubject.set(sel.subjectKey, sel.section);
  }

  const unchangedItems: CourseSection[] = [];
  const swapItems: TemplateSwapItem[] = [];
  const extraItems: TemplateExtraItem[] = [];
  const unmatchedItems: TimetableTemplateItem[] = [];
  const seenTemplateSubjects = new Set<string>();

  for (const rawItem of template.items) {
    const matched = matchTemplateItemToSection(rawItem, allSections);
    if (!matched) {
      unmatchedItems.push(rawItem);
      continue;
    }
    const subjectKey = getSubjectKey(matched);
    if (seenTemplateSubjects.has(subjectKey)) continue;
    seenTemplateSubjects.add(subjectKey);

    const existing = currentBySubject.get(subjectKey);
    if (existing) {
      if (existing.id_to_hoc === matched.id_to_hoc) {
        unchangedItems.push(matched);
      } else {
        swapItems.push({
          subjectKey,
          currentSection: existing,
          targetSection: matched,
          isOutOfSlot: matched.sl_cl <= 0,
        });
      }
    } else {
      extraItems.push({
        subjectKey,
        targetSection: matched,
        isOutOfSlot: matched.sl_cl <= 0,
      });
    }
  }

  // Exact match check: every current subject is in template with same id_to_hoc,
  // no swaps, no extra courses, no unmatched items.
  const isIdentical =
    unmatchedItems.length === 0 &&
    swapItems.length === 0 &&
    extraItems.length === 0 &&
    unchangedItems.length === currentEffective.length &&
    unchangedItems.length > 0;

  if (isIdentical) {
    return {
      scenario: 'identical',
      isIdentical: true,
      unchangedItems,
      swapItems,
      extraItems,
      unmatchedItems,
      selectedAvailableTargets: [],
      selectedFullTargets: [],
      partialConflicts: [],
      otherConflicts: [],
    };
  }

  // Build selected target lists (all swaps + user-checked extra subjects)
  const selectedAvailableTargets: CourseSection[] = [];
  const selectedFullTargets: Array<{
    subjectKey: string;
    targetSection: CourseSection;
    currentSection?: CourseSection;
  }> = [];

  for (const sw of swapItems) {
    if (sw.isOutOfSlot) {
      selectedFullTargets.push({
        subjectKey: sw.subjectKey,
        targetSection: sw.targetSection,
        currentSection: sw.currentSection,
      });
    } else {
      selectedAvailableTargets.push(sw.targetSection);
    }
  }

  for (const ex of extraItems) {
    if (!selectedExtraKeys[ex.subjectKey]) continue;
    if (ex.isOutOfSlot) {
      selectedFullTargets.push({
        subjectKey: ex.subjectKey,
        targetSection: ex.targetSection,
      });
    } else {
      selectedAvailableTargets.push(ex.targetSection);
    }
  }

  // Check conflicts if we apply `selectedAvailableTargets` right now while
  // keeping the OLD sections of `selectedFullTargets` (because full swaps can't move yet!)
  const partialConflicts: PartialApplyConflict[] = [];
  for (const avail of selectedAvailableTargets) {
    for (const fullItem of selectedFullTargets) {
      if (!fullItem.currentSection) continue;
      if (sectionsConflict(avail.sessions, fullItem.currentSection.sessions)) {
        partialConflicts.push({
          availableTarget: avail,
          blockingCourse: fullItem.currentSection,
          blockingFullSwapTarget: fullItem.targetSection,
        });
      }
    }
  }

  // Also check conflicts against untouched current courses (not in swaps)
  const swapSubjectKeys = new Set(swapItems.map((s) => s.subjectKey));
  const untouchedCurrent = currentEffective
    .filter((sel) => !swapSubjectKeys.has(sel.subjectKey))
    .map((sel) => sel.section);

  const otherConflicts: Array<{ target: CourseSection; conflictWith: CourseSection }> = [];
  const allSelectedTargets = [
    ...selectedAvailableTargets,
    ...selectedFullTargets.map((f) => f.targetSection),
  ];
  for (const target of allSelectedTargets) {
    for (const cur of untouchedCurrent) {
      if (getSubjectKey(cur) === getSubjectKey(target)) continue;
      if (sectionsConflict(target.sessions, cur.sessions)) {
        otherConflicts.push({ target, conflictWith: cur });
      }
    }
  }

  let scenario: TemplateImportScenario;
  if (selectedAvailableTargets.length === 0 && selectedFullTargets.length === 0) {
    scenario = 'no_changes_selected';
  } else if (selectedFullTargets.length === 0) {
    scenario = 'ready_all_available';
  } else if (selectedAvailableTargets.length === 0) {
    scenario = 'only_full_courses_to_watch';
  } else if (partialConflicts.length > 0) {
    scenario = 'partial_conflict_needs_bundle_watch';
  } else {
    scenario = 'partial_no_conflict_optional_watch';
  }

  return {
    scenario,
    isIdentical: false,
    unchangedItems,
    swapItems,
    extraItems,
    unmatchedItems,
    selectedAvailableTargets,
    selectedFullTargets,
    partialConflicts,
    otherConflicts,
  };
}
