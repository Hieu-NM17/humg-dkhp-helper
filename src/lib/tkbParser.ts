import type {
  CourseSection,
  DateRange,
  ParsedSession,
  SemesterHalfFilter,
  SemesterTimeline,
  SessionHalfSpan,
} from '../types/dkmh';

export const DAY_LABELS: Record<number, string> = {
  2: 'Thứ 2',
  3: 'Thứ 3',
  4: 'Thứ 4',
  5: 'Thứ 5',
  6: 'Thứ 6',
  7: 'Thứ 7',
  8: 'Chủ nhật',
};

export const HUMG_PERIOD_TIMES: Record<number, { start: string; end: string }> = {
  1: { start: '06:45', end: '07:35' },
  2: { start: '07:45', end: '08:35' },
  3: { start: '08:45', end: '09:35' },
  4: { start: '09:45', end: '10:35' },
  5: { start: '10:45', end: '11:35' },
  6: { start: '12:30', end: '13:20' },
  7: { start: '13:30', end: '14:20' },
  8: { start: '14:30', end: '15:20' },
  9: { start: '15:30', end: '16:20' },
  10: { start: '16:30', end: '17:20' },
  11: { start: '17:30', end: '18:20' },
  12: { start: '18:30', end: '19:20' },
  13: { start: '19:30', end: '20:20' },
};

export function normalizeVietnamese(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function decodeHtmlEntities(html: string): string {
  return html
    .replace(/&nbsp;/gi, ' ')
    .replace(/&rarr;|&#8594;/gi, '->')
    .replace(/&gt;/gi, '>')
    .replace(/&lt;/gi, '<')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function splitTkbHtmlBlocks(tkbHtml: string): string[] {
  if (!tkbHtml || !tkbHtml.trim()) return [];
  // AQTech separates sessions with <hr>, <br>, or <div>/<p> blocks
  const withDelimiters = tkbHtml
    .replace(/<hr\s*\/?>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(withDelimiters)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function parseDayOfWeek(line: string): number | null {
  const norm = normalizeVietnamese(line);

  // Thứ 2..7 / Thu 2..7 / T2..T7
  const numMatch = norm.match(/(?:^|[\s,;(|])(?:thu\s*|t)([2-7])(?=\b|[\s,;)|:])/i);
  if (numMatch) {
    return Number(numMatch[1]);
  }

  // Word forms in Vietnamese / English
  const wordMap: Array<[RegExp, number]> = [
    [/\bthu\s+hai\b|\bmonday\b|\bmon\b/, 2],
    [/\bthu\s+ba\b|\btuesday\b|\btue\b/, 3],
    [/\bthu\s+tu\b|\bwednesday\b|\bwed\b/, 4],
    [/\bthu\s+nam\b|\bthursday\b|\bthu\b(?!\s*[2-8])/, 5],
    [/\bthu\s+sau\b|\bfriday\b|\bfri\b/, 6],
    [/\bthu\s+bay\b|\bsaturday\b|\bsat\b/, 7],
    [/\bchu\s+nhat\b|\bcn\b|\bthu\s*8\b|\bt8\b|\bsunday\b|\bsun\b/, 8],
  ];
  for (const [regex, day] of wordMap) {
    if (regex.test(norm)) return day;
  }
  return null;
}

function parsePeriodRange(line: string): { start: number; end: number } | null {
  const norm = normalizeVietnamese(line);

  // Pattern 1: "từ tiết 1 đến (tiết) 3", "tiết 1 -> 3", "tiết 1-3", "tiết 1 đến 3", "tiet 1..3"
  const rangeMatch = norm.match(
    /(?:tu\s+)?tiet\s*:?\s*(\d{1,2})\s*(?:->|-->|=>|-|–|—|\.\.|den(?:\s+tiet)?|to)\s*(\d{1,2})/i
  );
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    if (start >= 1 && start <= 16 && end >= start && end <= 16) {
      return { start, end };
    }
  }

  // Pattern 2: "tiết BĐ: 1, số tiết: 3" or "tiết 1 (3 tiết)"
  const bdCountMatch = norm.match(/tiet\s*(?:bd|bat\s*dau)?\s*:?\s*(\d{1,2})[^0-9]{0,20}(?:so\s*tiet\s*:?\s*(\d{1,2})|\((\d{1,2})\s*tiet\))/i);
  if (bdCountMatch) {
    const start = Number(bdCountMatch[1]);
    const count = Number(bdCountMatch[2] || bdCountMatch[3]);
    if (start >= 1 && count >= 1 && start + count - 1 <= 16) {
      return { start, end: start + count - 1 };
    }
  }

  // Pattern 3: comma-separated list "tiết 1,2,3" or "tiết 1, 2, 3"
  const listMatch = norm.match(/tiet\s*:?\s*(\d{1,2}(?:\s*,\s*\d{1,2})+)/i);
  if (listMatch) {
    const nums = listMatch[1]
      .split(',')
      .map((n) => Number(n.trim()))
      .filter((n) => n >= 1 && n <= 16);
    if (nums.length > 0) {
      return { start: Math.min(...nums), end: Math.max(...nums) };
    }
  }

  // Pattern 4: compact digit run like "tiết 123" or "tiết 789" (common in Edusoft/AQTech)
  const compactMatch = norm.match(/tiet\s*:?\s*([1-9]{2,5})\b/i);
  if (compactMatch) {
    const digits = compactMatch[1].split('').map(Number);
    const isConsecutive = digits.every((d, idx) => idx === 0 || d === digits[idx - 1] + 1);
    if (isConsecutive) {
      return { start: digits[0], end: digits[digits.length - 1] };
    }
  }

  // Pattern 5: single period "tiết 7"
  const singleMatch = norm.match(/tiet\s*:?\s*(\d{1,2})\b/i);
  if (singleMatch) {
    const p = Number(singleMatch[1]);
    if (p >= 1 && p <= 16) {
      return { start: p, end: p };
    }
  }

  return null;
}

function parseRoom(line: string): string {
  const m = line.match(
    /(?:^|[\s,;|(])(?:ph[oò]ng(?:\s+h[oọ]c)?|ph\.?(?=\s|:)|p\.|room)\s*:?\s*([^,;|\n]+)/i
  );
  if (!m) return '';
  const room = m[1]
    .replace(/\b(?:c[oơ]\s*s[oở]|cs\.?(?:\s*:|\s+|\d)|gi[aả]ng\s*vi[eê]n|gv|tu[aầ]n|t[uừ]\s*ng[aà]y|ng[aà]y|\d{1,2}\/\d{1,2}).*$/i, '')
    .replace(/^[\s.:;\-]+|[\s.:;\-]+$/g, '')
    .trim();
  // Reject punctuation-only or placeholder strings
  if (!room || /^[\s._\-/]+$/.test(room)) return '';
  return room;
}

function parseCampus(line: string): string {
  const m = line.match(
    /(?:^|[\s,;|(])(?:c[oơ]\s*s[oở]\s*:?\s*|cs\.?\s*:\s*|cs\.?\s+|cs(?=\d))([^,;|\n]+)/i
  );
  if (!m) return '';
  const cleaned = m[1]
    .replace(/\b(?:ph[oò]ng|ph\.?(?=\s|:)|p\.|room|gi[aả]ng\s*vi[eê]n|cbgd|gv\.?|tu[aầ]n|t[uừ]\s*ng[aà]y|ng[aà]y|\d{1,2}[\/.\-]\d{1,2}).*$/i, '')
    .replace(/^[\s.:;\-]+|[\s.:;\-]+$/g, '')
    .trim();
  if (!cleaned || /^[\s._\-/]+$/.test(cleaned)) return '';
  return `CS ${cleaned}`;
}

function parseLecturer(line: string): string {
  const m = line.match(
    /(?:^|[\s,;|(])(?:gi[aả]ng\s*vi[eê]n|cbgd|gv\.?)\s*:?\s*([^,;|\n]+)/i
  );
  if (!m) return '';
  const cleaned = m[1]
    .replace(/\b(?:ph[oò]ng|ph\.?(?=\s|:)|p\.|room|c[oơ]\s*s[oở]|cs\.?(?:\s*:|\s+|\d)|tu[aầ]n|t[uừ]\s*ng[aà]y|ng[aà]y|\d{1,2}[\/.\-]\d{1,2}).*$/i, '')
    .replace(/^[\s.:;\-]+|[\s.:;\-]+$/g, '')
    .trim();
  if (!cleaned || /^[\s._\-/]+$/.test(cleaned)) return '';
  return cleaned;
}

function parseVietnamDateToMs(raw: string): number | null {
  const m = raw.trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  let year = Number(m[3]);
  if (year < 100) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) return null;
  const d = new Date(year, month - 1, day);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

function parseDateRanges(line: string): DateRange[] {
  const ranges: DateRange[] = [];
  const rangeRe =
    /(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})\s*(?:->|-->|=>|-|–|—|đến|den|to)\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/gi;
  let m: RegExpExecArray | null;
  while ((m = rangeRe.exec(line)) !== null) {
    const startMs = parseVietnamDateToMs(m[1]);
    const endMs = parseVietnamDateToMs(m[2]);
    if (startMs !== null && endMs !== null) {
      ranges.push({
        startMs: Math.min(startMs, endMs),
        endMs: Math.max(startMs, endMs),
      });
    }
  }
  if (ranges.length === 0) {
    // Fallback: single explicit date on the line
    const singleRe = /\b(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})\b/g;
    const found: number[] = [];
    while ((m = singleRe.exec(line)) !== null) {
      const ms = parseVietnamDateToMs(m[1]);
      if (ms !== null) found.push(ms);
    }
    if (found.length === 1) {
      ranges.push({ startMs: found[0], endMs: found[0] });
    } else if (found.length >= 2) {
      ranges.push({ startMs: Math.min(...found), endMs: Math.max(...found) });
    }
  }
  return ranges;
}

function parseWeekNumbers(line: string): number[] {
  const norm = normalizeVietnamese(line);
  const weeks = new Set<number>();

  // Pattern 1: AQTech fixed-width week mask e.g. "12345678--------" or "----56789012----"
  const maskMatch = line.match(/(?:^|[\s,:;(])([0-9\-_]{8,25})(?=$|[\s,;)])/);
  if (maskMatch && maskMatch[1].includes('-')) {
    const mask = maskMatch[1];
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] !== '-' && mask[i] !== '_') {
        weeks.add(i + 1);
      }
    }
    if (weeks.size > 0) return Array.from(weeks).sort((a, b) => a - b);
  }

  // Pattern 2: "tuần 1-8", "tuần 9->16", "tuần 1 đến 8"
  const weekRangeRe = /tuan\s*:?\s*(\d{1,2})\s*(?:->|=>|-|–|den|to)\s*(\d{1,2})/gi;
  let m: RegExpExecArray | null;
  while ((m = weekRangeRe.exec(norm)) !== null) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a >= 1 && b >= a && b <= 52) {
      for (let w = a; w <= b; w++) weeks.add(w);
    }
  }

  // Pattern 3: "tuần 1, 2, 3, 4"
  if (weeks.size === 0) {
    const listMatch = norm.match(/tuan\s*:?\s*(\d{1,2}(?:\s*,\s*\d{1,2})+)/i);
    if (listMatch) {
      for (const part of listMatch[1].split(',')) {
        const w = Number(part.trim());
        if (w >= 1 && w <= 52) weeks.add(w);
      }
    }
  }

  return Array.from(weeks).sort((a, b) => a - b);
}

function parseWeeks(line: string): string {
  const dateRange = line.match(
    /\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?\s*(?:->|-|–|đến|den|to)\s*\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?/i
  );
  if (dateRange) return dateRange[0].trim();
  const weekMatch = line.match(/tu[aầ]n\s*:?\s*([^,;|\n]+)/i);
  if (weekMatch) return `Tuần ${weekMatch[1].trim()}`;
  const maskMatch = line.match(/(?:^|[\s,:;(])([0-9\-_]{8,25})(?=$|[\s,;)])/);
  if (maskMatch && maskMatch[1].includes('-')) return `Tuần ${maskMatch[1]}`;
  return '';
}

function mergeUniqueField(existing: string, incoming: string, sep = ', '): string {
  const parts = existing
    .split(sep)
    .map((x) => x.trim())
    .filter(Boolean);
  const next = incoming.trim();
  if (next && !parts.some((p) => p.toLowerCase() === next.toLowerCase())) {
    parts.push(next);
  }
  return parts.join(sep);
}

function mergeDateRanges(existing: DateRange[], incoming: DateRange[]): DateRange[] {
  const combined = [...existing];
  for (const r of incoming) {
    if (!combined.some((c) => c.startMs === r.startMs && c.endMs === r.endMs)) {
      combined.push(r);
    }
  }
  return combined.sort((a, b) => a.startMs - b.startMs);
}

function mergeWeekNumbers(existing: number[], incoming: number[]): number[] {
  return Array.from(new Set([...existing, ...incoming])).sort((a, b) => a - b);
}

export function parseTkbHtml(tkbHtml?: string): {
  sessions: ParsedSession[];
  unparsedLines: string[];
} {
  const lines = splitTkbHtmlBlocks(tkbHtml || '');
  const mergedBySlot = new Map<string, ParsedSession>();
  const unparsedLines: string[] = [];

  for (const line of lines) {
    const dayOfWeek = parseDayOfWeek(line);
    const periods = parsePeriodRange(line);
    if (dayOfWeek !== null && periods !== null) {
      const slotKey = `${dayOfWeek}-${periods.start}-${periods.end}`;
      const room = parseRoom(line);
      const campus = parseCampus(line);
      const lecturer = parseLecturer(line);
      const weeksText = parseWeeks(line);
      const dateRanges = parseDateRanges(line);
      const weekNumbers = parseWeekNumbers(line);
      const existing = mergedBySlot.get(slotKey);

      if (existing) {
        existing.room = mergeUniqueField(existing.room, room);
        existing.campus = mergeUniqueField(existing.campus, campus);
        existing.lecturer = mergeUniqueField(existing.lecturer, lecturer);
        existing.weeksText = mergeUniqueField(existing.weeksText, weeksText, '; ');
        existing.dateRanges = mergeDateRanges(existing.dateRanges, dateRanges);
        existing.weekNumbers = mergeWeekNumbers(existing.weekNumbers, weekNumbers);
        if (!existing.rawText.includes(line)) {
          existing.rawText = `${existing.rawText}\n${line}`;
        }
      } else {
        mergedBySlot.set(slotKey, {
          dayOfWeek,
          dayLabel: DAY_LABELS[dayOfWeek] || `Thứ ${dayOfWeek}`,
          startPeriod: periods.start,
          endPeriod: periods.end,
          periodCount: periods.end - periods.start + 1,
          room,
          campus,
          lecturer,
          weeksText,
          dateRanges,
          weekNumbers,
          rawText: line,
        });
      }
    } else {
      unparsedLines.push(line);
    }
  }

  return { sessions: Array.from(mergedBySlot.values()), unparsedLines };
}

function dateRangesOverlap(a: DateRange[], b: DateRange[]): boolean {
  for (const ra of a) {
    for (const rb of b) {
      if (ra.startMs <= rb.endMs && rb.startMs <= ra.endMs) {
        return true;
      }
    }
  }
  return false;
}

function weekNumbersOverlap(a: number[], b: number[]): boolean {
  const setB = new Set(b);
  return a.some((w) => setB.has(w));
}

export function sessionsOverlap(a: ParsedSession, b: ParsedSession): boolean {
  if (a.dayOfWeek !== b.dayOfWeek) return false;
  const periodsIntersect = a.startPeriod <= b.endPeriod && b.startPeriod <= a.endPeriod;
  if (!periodsIntersect) return false;

  // If both sessions carry concrete date ranges, only conflict when dates also overlap
  if (a.dateRanges.length > 0 && b.dateRanges.length > 0) {
    return dateRangesOverlap(a.dateRanges, b.dateRanges);
  }
  // If both sessions carry concrete week numbers, only conflict when weeks also overlap
  if (a.weekNumbers.length > 0 && b.weekNumbers.length > 0) {
    return weekNumbersOverlap(a.weekNumbers, b.weekNumbers);
  }
  return true;
}

export function sectionsConflict(a: ParsedSession[], b: ParsedSession[]): boolean {
  for (const sa of a) {
    for (const sb of b) {
      if (sessionsOverlap(sa, sb)) return true;
    }
  }
  return false;
}

function formatMonthLabel(ms: number): string {
  const d = new Date(ms);
  return `T${d.getMonth() + 1}`;
}

/**
 * Infers the semester's overall date/week span and midpoint from all sections
 * so half-semester courses (e.g. Oct-Dec vs Jan-Apr) can be classified accurately.
 */
export function computeSemesterTimeline(sections: CourseSection[]): SemesterTimeline {
  let minMs = Infinity;
  let maxMs = -Infinity;
  let minWeek = Infinity;
  let maxWeek = -Infinity;

  for (const sec of sections) {
    for (const ses of sec.sessions) {
      for (const r of ses.dateRanges) {
        if (r.startMs < minMs) minMs = r.startMs;
        if (r.endMs > maxMs) maxMs = r.endMs;
      }
      for (const w of ses.weekNumbers) {
        if (w < minWeek) minWeek = w;
        if (w > maxWeek) maxWeek = w;
      }
    }
  }

  const DAY_MS = 86_400_000;
  if (Number.isFinite(minMs) && Number.isFinite(maxMs) && maxMs - minMs >= 35 * DAY_MS) {
    const midMs = Math.round((minMs + maxMs) / 2);
    const firstEndLabel = formatMonthLabel(midMs);
    const secondStartLabel = formatMonthLabel(midMs + 7 * DAY_MS);
    return {
      hasSplitData: true,
      minMs,
      maxMs,
      midMs,
      firstHalfLabel: `${formatMonthLabel(minMs)}–${firstEndLabel}`,
      secondHalfLabel: `${secondStartLabel}–${formatMonthLabel(maxMs)}`,
    };
  }

  if (Number.isFinite(minWeek) && Number.isFinite(maxWeek) && maxWeek - minWeek >= 6) {
    const midWeek = Math.floor((minWeek + maxWeek) / 2);
    return {
      hasSplitData: true,
      minWeek,
      maxWeek,
      midWeek,
      firstHalfLabel: `Tuần ${minWeek}–${midWeek}`,
      secondHalfLabel: `Tuần ${midWeek + 1}–${maxWeek}`,
    };
  }

  return {
    hasSplitData: false,
    firstHalfLabel: 'Đợt 1',
    secondHalfLabel: 'Đợt 2',
  };
}

export function classifySessionHalf(
  session: ParsedSession,
  timeline: SemesterTimeline
): SessionHalfSpan {
  if (!timeline.hasSplitData) return 'full';

  if (
    timeline.minMs !== undefined &&
    timeline.maxMs !== undefined &&
    timeline.midMs !== undefined &&
    session.dateRanges.length > 0
  ) {
    const sMin = Math.min(...session.dateRanges.map((r) => r.startMs));
    const sMax = Math.max(...session.dateRanges.map((r) => r.endMs));
    const totalSpan = timeline.maxMs - timeline.minMs;
    const buffer = Math.min(14 * 86_400_000, totalSpan * 0.12);
    const inFirst = sMin < timeline.midMs - buffer;
    const inSecond = sMax > timeline.midMs + buffer;
    if (inFirst && !inSecond) return 'first_half';
    if (inSecond && !inFirst) return 'second_half';
    return 'full';
  }

  if (
    timeline.minWeek !== undefined &&
    timeline.maxWeek !== undefined &&
    timeline.midWeek !== undefined &&
    session.weekNumbers.length > 0
  ) {
    const wMin = Math.min(...session.weekNumbers);
    const wMax = Math.max(...session.weekNumbers);
    const inFirst = wMin <= timeline.midWeek;
    const inSecond = wMax > timeline.midWeek;
    if (inFirst && !inSecond) return 'first_half';
    if (inSecond && !inFirst) return 'second_half';
    return 'full';
  }

  return 'full';
}

export function classifySectionHalf(
  section: CourseSection,
  timeline: SemesterTimeline
): SessionHalfSpan {
  if (section.sessions.length === 0) return 'full';
  const spans = new Set(section.sessions.map((s) => classifySessionHalf(s, timeline)));
  if (spans.size === 1) {
    return spans.values().next().value as SessionHalfSpan;
  }
  return 'full';
}

export function sessionMatchesHalfFilter(
  halfSpan: SessionHalfSpan,
  filter: SemesterHalfFilter
): boolean {
  if (filter === 'all') return true;
  if (halfSpan === 'full') return true;
  return halfSpan === filter;
}
