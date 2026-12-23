/**
 * Generates the AQTech anti-replay `ua` header used by daotaodaihoc.humg.edu.vn.
 * Replicated faithfully from the portal's Angular HttpClient wrapper (`be` / `D`).
 */

const BASE_TABLE = [
  58, 43, 197, 133, 4, 165, 110, 3, 44, 202, 186, 28, 118, 177, 32, 94,
  219, 6, 199, 27, 101, 191, 66, 115, 234, 120, 10, 236, 104, 108, 74, 247,
  68, 198, 62, 203, 17, 102, 185, 42,
];

function getScTable(): number[] {
  return BASE_TABLE.slice(-36).slice(0, 32);
}

function getRoundKey(seed: number): number[] {
  const table = getScTable();
  const step = (seed % 3) + 1;
  return Array.from({ length: 10 }, (_, idx) => table[(seed + idx * step) % table.length]);
}

export function xorEncode(plain: string, seed: number): number[] {
  const key = getRoundKey(seed).reverse();
  const codes = Array.from(plain, (ch) => ch.charCodeAt(0));
  const keyStream: number[] = [];
  while (keyStream.length < codes.length) {
    keyStream.push(...key);
  }
  return codes.map((code, idx) => code ^ keyStream[idx]);
}

export function extractApiSegment(url: string): string {
  let normalized = (url || '').toLowerCase();
  if (normalized.startsWith('api/')) {
    normalized = '/' + normalized;
  }
  const idx = normalized.indexOf('/api/');
  if (idx < 0) return '';
  return normalized.slice(idx + 5).toUpperCase();
}

function utf8StringToBase64(str: string): string {
  const utf8Bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < utf8Bytes.length; i++) {
    binary += String.fromCharCode(utf8Bytes[i]);
  }
  return btoa(binary);
}

export function generateUaHeader(
  url: string,
  options?: { nowMs?: number; offsetMs?: number; randFn?: (max: number) => number }
): string | null {
  let segment = extractApiSegment(url);
  if (!segment) return null;
  if (segment.length > 22) {
    segment = segment.slice(0, 22);
  }
  const rnd = options?.randFn ?? ((max: number) => Math.ceil(Math.random() * max));
  const nowMs = (options?.nowMs ?? Date.now()) - (options?.offsetMs ?? 0);
  const payload = `${rnd(89) + 10}${nowMs}${rnd(89) + 10}${segment}`;
  const seed = rnd(31);
  const encodedChars = [seed + 32, ...xorEncode(payload, seed)]
    .map((code) => String.fromCharCode(code))
    .join('');
  return utf8StringToBase64(encodedChars);
}
