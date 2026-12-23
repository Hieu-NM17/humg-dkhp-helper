import { describe, expect, it } from 'vitest';
import { extractApiSegment, generateUaHeader, xorEncode } from '../uaHeader';
import {
  classifySectionHalf,
  computeSemesterTimeline,
  HUMG_PERIOD_TIMES,
  parseTkbHtml,
  sectionsConflict,
} from '../tkbParser';
import { buildTimetableBlocks, computeDraftDiff } from '../draftEngine';
import { getDemoPortalData, resetDemoState } from '../mockData';
import {
  analyzeTemplateImport,
  buildShareableTemplate,
  parseTimetableTemplateInput,
} from '../templateEngine';

describe('AQTech uaHeader generator', () => {
  it('extracts and uppercases API path segment correctly', () => {
    expect(extractApiSegment('/api/dkmh/w-locdsnhomto')).toBe('DKMH/W-LOCDSNHOMTO');
    expect(extractApiSegment('https://daotaodaihoc.humg.edu.vn/api/dkmh/w-xulydkmhsinhvien')).toBe(
      'DKMH/W-XULYDKMHSINHVIEN'
    );
    expect(extractApiSegment('/assets/config.json')).toBe('');
  });

  it('matches legacy unescape(encodeURIComponent) encoding identically', () => {
    const fixedRand = (max: number) => Math.min(max, 7);
    const ua = generateUaHeader('/api/dkmh/w-locdsnhomto', {
      nowMs: 1700000000000,
      offsetMs: 0,
      randFn: fixedRand,
    });
    expect(ua).toBeTruthy();

    // Verify against exact AQTech original expression
    const payload = `${7 + 10}1700000000000${7 + 10}DKMH/W-LOCDSNHOMTO`;
    const seed = 7;
    const raw = [seed + 32, ...xorEncode(payload, seed)]
      .map((c) => String.fromCharCode(c))
      .join('');
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    const expected = btoa(unescape(encodeURIComponent(raw)));
    expect(ua).toBe(expected);
  });
});

describe('TKB HTML parser', () => {
  it('matches official HUMG period timing (Tiết 1 starts 06:45, 50m class + 10m break)', () => {
    expect(HUMG_PERIOD_TIMES[1]).toEqual({ start: '06:45', end: '07:35' });
    expect(HUMG_PERIOD_TIMES[2]).toEqual({ start: '07:45', end: '08:35' });
    expect(HUMG_PERIOD_TIMES[5]).toEqual({ start: '10:45', end: '11:35' });
    expect(HUMG_PERIOD_TIMES[6]).toEqual({ start: '12:30', end: '13:20' });
    expect(HUMG_PERIOD_TIMES[7]).toEqual({ start: '13:30', end: '14:20' });
    expect(HUMG_PERIOD_TIMES[13]).toEqual({ start: '19:30', end: '20:20' });
  });

  it('parses standard HUMG/AQTech multi-session HTML separated by <hr>', () => {
    const html =
      'Thứ 2, tiết 1->3, phòng C502, GV Nguyễn Minh Tuấn, tuần 1-15<hr>Thứ 5, tiết 4->5, phòng PM-B203, GV Nguyễn Minh Tuấn, tuần 5-14';
    const { sessions, unparsedLines } = parseTkbHtml(html);
    expect(unparsedLines).toHaveLength(0);
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toMatchObject({
      dayOfWeek: 2,
      startPeriod: 1,
      endPeriod: 3,
      periodCount: 3,
      room: 'C502',
      lecturer: 'Nguyễn Minh Tuấn',
    });
    expect(sessions[1]).toMatchObject({
      dayOfWeek: 5,
      startPeriod: 4,
      endPeriod: 5,
      periodCount: 2,
      room: 'PM-B203',
    });
  });

  it('handles compact period digits, Chủ nhật, and từ tiết X đến Y formats', () => {
    const html =
      'T3, tiết 789, P.A201, GV: Trần A<br/>Chủ nhật, từ tiết 1 đến tiết 4, phòng B102, 05/01/26 đến 15/03/26';
    const { sessions, unparsedLines } = parseTkbHtml(html);
    expect(unparsedLines).toHaveLength(0);
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toMatchObject({ dayOfWeek: 3, startPeriod: 7, endPeriod: 9 });
    expect(sessions[1]).toMatchObject({ dayOfWeek: 8, startPeriod: 1, endPeriod: 4 });
  });

  it('merges duplicate day+period phases separated by <hr> into a single timetable block', () => {
    const html =
      'Thứ 2, tiết 1->2, phòng A101, GV Nguyễn A, 05/01/26 đến 01/02/26<hr>Thứ 2, tiết 1->2, phòng A101, GV Nguyễn A, 23/02/26 đến 12/04/26<hr>Thứ 4, tiết 1->2, phòng ., GV Nguyễn A, 05/01/26 đến 01/02/26';
    const { sessions, unparsedLines } = parseTkbHtml(html);
    expect(unparsedLines).toHaveLength(0);
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toMatchObject({
      dayOfWeek: 2,
      startPeriod: 1,
      endPeriod: 2,
      room: 'A101',
      weeksText: '05/01/26 đến 01/02/26; 23/02/26 đến 12/04/26',
    });
    expect(sessions[1]).toMatchObject({
      dayOfWeek: 4,
      startPeriod: 1,
      endPeriod: 2,
      room: '',
    });
  });

  it('detects schedule conflicts accurately', () => {
    const a = parseTkbHtml('Thứ 2, tiết 1->3, phòng A101').sessions;
    const b = parseTkbHtml('Thứ 2, tiết 3->5, phòng B202').sessions;
    const c = parseTkbHtml('Thứ 2, tiết 4->5, phòng B202').sessions;
    expect(sectionsConflict(a, b)).toBe(true);
    expect(sectionsConflict(a, c)).toBe(false);
  });

  it('parses real HUMG Ph room and CS/Cơ sở campus formats accurately', () => {
    const html =
      'Thứ 4,tiết 8->9,Ph HNAA303,CS 1,GV Nguyễn Thị Lan Hương,24/02/27 đến 02/06/27<hr>Thứ 3,tiết 6->7,Ph HNBG506,CS 2,GV Nguyễn Thùy Dương,05/01/27 đến 26/01/27<hr>Thứ 3,tiết 6->7,Ph HNBG506,CS 2,GV Nguyễn Thùy Dương,23/02/27 đến 16/03/27<hr>Thứ 4,tiết 1->2,Ph HNA1-103,Cơ sở 4,GV Nguyễn Thùy Linh,24/02/27 đến 10/03/27';
    const { sessions, unparsedLines } = parseTkbHtml(html);
    expect(unparsedLines).toHaveLength(0);
    expect(sessions).toHaveLength(3);
    expect(sessions[0]).toMatchObject({
      dayOfWeek: 4,
      startPeriod: 8,
      endPeriod: 9,
      room: 'HNAA303',
      campus: 'CS 1',
      lecturer: 'Nguyễn Thị Lan Hương',
    });
    expect(sessions[1]).toMatchObject({
      dayOfWeek: 3,
      startPeriod: 6,
      endPeriod: 7,
      room: 'HNBG506',
      campus: 'CS 2',
      lecturer: 'Nguyễn Thùy Dương',
    });
    expect(sessions[2]).toMatchObject({
      dayOfWeek: 4,
      startPeriod: 1,
      endPeriod: 2,
      room: 'HNA1-103',
      campus: 'CS 4',
    });

    // Does not falsely match CSDL or words starting with cs
    const noCs = parseTkbHtml('Thứ 2, tiết 1->3, phòng CSDL1, GV Nguyễn Văn A').sessions;
    expect(noCs[0].campus).toBe('');
    expect(noCs[0].room).toBe('CSDL1');
  });
});

describe('Draft diff & timetable engine', () => {
  it('distinguishes first-half vs second-half courses and avoids false conflicts across halves', () => {
    resetDemoState();
    const demo = getDemoPortalData();
    const timeline = computeSemesterTimeline(demo.sections);
    expect(timeline.hasSplitData).toBe(true);

    const firstHalfCourse = demo.sections.find((s) => s.id_to_hoc === '701001201')!; // Oct-Dec, Thứ 3 tiết 4-5
    const secondHalfCourse = demo.sections.find((s) => s.id_to_hoc === '708040101')!; // Jan-Apr, Thứ 3 tiết 4-5
    const fullCourse = demo.sections.find((s) => s.id_to_hoc === '708010101')!; // Oct-Mar

    expect(classifySectionHalf(firstHalfCourse, timeline)).toBe('first_half');
    expect(classifySectionHalf(secondHalfCourse, timeline)).toBe('second_half');
    expect(classifySectionHalf(fullCourse, timeline)).toBe('full');

    // Same day & period (Thứ 3, tiết 4-5), but non-overlapping halves => NO conflict!
    expect(sectionsConflict(firstHalfCourse.sessions, secondHalfCourse.sessions)).toBe(false);

    // Filtering timetable by half shows only matching half + full-semester courses
    const draft = {
      '7010012': '701001201',
      '7080401': '708040101',
    };
    const tbFirst = buildTimetableBlocks({
      allSections: demo.sections,
      registered: demo.registered,
      draftChoices: draft,
      focusedSubjectKey: null,
      hoveredSection: null,
      watchedItems: [],
      semesterHalf: 'first_half',
      timeline,
    });
    expect(tbFirst.conflictCount).toBe(0);
    expect(tbFirst.blocks.some((b) => b.section.id_to_hoc === '701001201')).toBe(true);
    expect(tbFirst.blocks.some((b) => b.section.id_to_hoc === '708040101')).toBe(false);
    expect(tbFirst.blocks.some((b) => b.section.id_to_hoc === '708010101')).toBe(true);

    const tbSecond = buildTimetableBlocks({
      allSections: demo.sections,
      registered: demo.registered,
      draftChoices: draft,
      focusedSubjectKey: null,
      hoveredSection: null,
      watchedItems: [],
      semesterHalf: 'second_half',
      timeline,
    });
    expect(tbSecond.blocks.some((b) => b.section.id_to_hoc === '701001201')).toBe(false);
    expect(tbSecond.blocks.some((b) => b.section.id_to_hoc === '708040101')).toBe(true);
    expect(tbSecond.blocks.some((b) => b.section.id_to_hoc === '708010101')).toBe(true);
  });

  it('parses AQTech week-mask strings like 12345678-------- vs --------90123456', () => {
    const a = parseTkbHtml('Thứ 2, tiết 1->2, phòng A101, 12345678--------').sessions;
    const b = parseTkbHtml('Thứ 2, tiết 1->2, phòng A102, --------90123456').sessions;
    expect(a[0].weekNumbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(b[0].weekNumbers).toEqual([9, 10, 11, 12, 13, 14, 15, 16]);
    expect(sectionsConflict(a, b)).toBe(false);
  });

  it('flags out-of-slot swaps safely without dropping existing section and shows ghost alternatives', () => {
    resetDemoState();
    const demo = getDemoPortalData();

    // Swap registered Cơ sở dữ liệu (7080101) to Nhóm 03 (id 708010103, sl_cl = 0)
    // Add Trí tuệ nhân tạo Nhóm 01 (id 708031201, sl_cl = 0)
    // Add Mạng máy tính Nhóm 02 (id 708011802, sl_cl = 25)
    const draft = {
      '7080101': '708010103',
      '7080312': '708031201',
      '7080118': '708011802',
    };

    const diffs = computeDraftDiff(demo.sections, demo.registered, draft);
    expect(diffs).toHaveLength(3);

    const swapDiff = diffs.find((d) => d.ma_mon === '7080101');
    expect(swapDiff?.type).toBe('watch_swap');
    expect(swapDiff?.isOutOfSlot).toBe(true);
    expect(swapDiff?.previousSection?.nhom_to).toBe('01');

    const addOutOfSlot = diffs.find((d) => d.ma_mon === '7080312');
    expect(addOutOfSlot?.type).toBe('watch_add');
    expect(addOutOfSlot?.isOutOfSlot).toBe(true);

    const addImmediate = diffs.find((d) => d.ma_mon === '7080118');
    expect(addImmediate?.type).toBe('add');
    expect(addImmediate?.isOutOfSlot).toBe(false);

    const tb = buildTimetableBlocks({
      allSections: demo.sections,
      registered: demo.registered,
      draftChoices: draft,
      focusedSubjectKey: '7080101',
      hoveredSection: null,
      watchedItems: [],
    });

    expect(tb.outOfSlotCount).toBe(2);
    expect(tb.blocks.some((b) => b.kind === 'out_of_slot' && b.section.id_to_hoc === '708010103')).toBe(
      true
    );
    // Ghost alternatives for focused subject 7080101 (Nhóm 01 and Nhóm 02)
    const ghosts = tb.blocks.filter((b) => b.kind === 'ghost_alternative');
    expect(ghosts.some((g) => g.section.nhom_to === '01')).toBe(true);
    expect(ghosts.some((g) => g.section.nhom_to === '02')).toBe(true);
  });
});

describe('TKB Template Export & Import Analyzer', () => {
  it('detects identical timetables accurately', () => {
    resetDemoState();
    const demo = getDemoPortalData();
    const exported = buildShareableTemplate({
      allSections: demo.sections,
      registered: demo.registered,
      draftChoices: {},
      hocKy: demo.hocKyDangKy,
    });
    const parsed = parseTimetableTemplateInput(JSON.stringify(exported));
    expect(parsed.error).toBeUndefined();
    const analysis = analyzeTemplateImport({
      template: parsed.template!,
      allSections: demo.sections,
      registered: demo.registered,
      draftChoices: {},
      selectedExtraKeys: {},
    });
    expect(analysis.isIdentical).toBe(true);
    expect(analysis.scenario).toBe('identical');
  });

  it('detects partial-apply conflict when an out-of-slot swap blocks another course in the template', () => {
    resetDemoState();
    const demo = getDemoPortalData();
    // User currently has Cơ sở dữ liệu N01 (Thứ 2 tiết 1-3) and Phát triển Web N01.
    // Template swaps CSDL -> N03 (HẾT SLOT, Thứ 3 tiết 7-9) AND adds Mạng máy tính N01 (CÒN SLOT, Thứ 2 tiết 1-3).
    // If we add Mạng máy tính N01 before CSDL swaps out of Thứ 2 tiết 1-3, it CONFLICTS!
    const parsed = parseTimetableTemplateInput(
      JSON.stringify({
        type: 'humg-tkb-template',
        version: 1,
        items: [
          { ma_mon: '7080101', id_to_hoc: '708010103', nhom_to: '03' },
          { ma_mon: '7080205', id_to_hoc: '708020501', nhom_to: '01' },
          { ma_mon: '7080118', id_to_hoc: '708011801', nhom_to: '01' },
        ],
      })
    );
    const analysis = analyzeTemplateImport({
      template: parsed.template!,
      allSections: demo.sections,
      registered: demo.registered,
      draftChoices: {},
      selectedExtraKeys: { '7080118': true },
    });
    expect(analysis.scenario).toBe('partial_conflict_needs_bundle_watch');
    expect(analysis.partialConflicts).toHaveLength(1);
    expect(analysis.partialConflicts[0].availableTarget.ma_mon).toBe('7080118');
    expect(analysis.partialConflicts[0].blockingCourse.ma_mon).toBe('7080101');
  });

  it('offers partial apply + optional watch when out-of-slot course does NOT conflict with other changes', () => {
    resetDemoState();
    const demo = getDemoPortalData();
    // Template swaps Phát triển Web N01 -> N02 (CÒN SLOT, Thứ 4 tiết 7-9) and adds Trí tuệ nhân tạo N01 (HẾT SLOT, Thứ 5 tiết 1-3).
    // No conflict between Web N02 and anything kept!
    const parsed = parseTimetableTemplateInput(
      JSON.stringify({
        type: 'humg-tkb-template',
        version: 1,
        items: [
          { ma_mon: '7080101', id_to_hoc: '708010101', nhom_to: '01' },
          { ma_mon: '7080205', id_to_hoc: '708020502', nhom_to: '02' },
          { ma_mon: '7080312', id_to_hoc: '708031201', nhom_to: '01' },
        ],
      })
    );
    const analysis = analyzeTemplateImport({
      template: parsed.template!,
      allSections: demo.sections,
      registered: demo.registered,
      draftChoices: {},
      selectedExtraKeys: { '7080312': true },
    });
    expect(analysis.scenario).toBe('partial_no_conflict_optional_watch');
    expect(analysis.partialConflicts).toHaveLength(0);
    expect(analysis.selectedAvailableTargets.map((s) => s.id_to_hoc)).toEqual(['708020502']);
    expect(analysis.selectedFullTargets.map((s) => s.targetSection.id_to_hoc)).toEqual(['708031201']);

    // If user unchecks extra course 7080312, only available swap remains -> ready_all_available!
    const analysisUnchecked = analyzeTemplateImport({
      template: parsed.template!,
      allSections: demo.sections,
      registered: demo.registered,
      draftChoices: {},
      selectedExtraKeys: { '7080312': false },
    });
    expect(analysisUnchecked.scenario).toBe('ready_all_available');
  });
});
