/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu Sheet/seed không có kiểu, giống script bơm 17/12 */
// Phần dùng chung: dòng Master -> item cho RPC sheet_sync_apply. Cùng luật với đợt bơm 17/12/2026.
import { createHash } from 'node:crypto';
import { transformMaster, type ParsedRow } from '../migrate/masterEtl.ts';
import { excelSerialToDateTime } from '../migrate/anonymize.ts';
import { toDbValues } from '../../supabase/functions/records-save/logic.ts';
import { importCreatedAt } from '../../supabase/functions/records-import/logic.ts';
import { applyLegacyImportTransformations, validateAndComputeCandidate } from '../../shared/validation.ts';
import * as seed from '../../shared/seedData.ts';

export interface Item {
  code: string; row: number; hash: string; vals: Record<string, unknown>;
  bad: string[]; reject: string | null; created_at: string | null;
}

const LOOSE = ['position', 'r1_status', 'r2_status', 'ob_status', 'r1_sub_status', 'r2_sub_status', 'ob_sub_status', 'attrition_reason', 'attrition_sub_reason'];
const LISTY = /^(r1_status|r2_status|ob_status|r1_sub_status|r2_sub_status|ob_sub_status|attrition_reason|attrition_sub_reason)$/;
const NOTES = ['r1_note', 'r2_note', 'ob_note'];
const PH = 'ghichutam';

function baseConfig(rows: ParsedRow[]): any {
  const lists: any = {};
  for (const l of (seed as any).INITIAL_DROPDOWN_LISTS) lists[l.key ?? l.listKey ?? l.id] = l.options.map((value: string) => ({ value, active: true }));
  lists.pic = [...new Set(rows.map((r) => String(r.raw.pic ?? '').trim()).filter(Boolean))].map((value) => ({ value, active: true }));
  const s: any = seed;
  return { lists, subSourceMapping: s.INITIAL_SUB_SOURCE_MAPPING, regionToLocations: s.INITIAL_REGION_TO_LOCATIONS, locationToSites: s.INITIAL_LOCATION_TO_SITES };
}

function looseConfig(rows: ParsedRow[]): any {
  const config = baseConfig(rows);
  const seen: Record<string, Set<string>> = {};
  for (const f of LOOSE) seen[f] = new Set(((config.lists[f] ||= []) as { value: string }[]).map((o) => o.value));
  for (const r of rows) {
    const t: any = applyLegacyImportTransformations({ ...r.raw } as any);
    for (const f of LOOSE) for (const v of [String(t[f] ?? '').trim(), String(r.raw[f] ?? '').trim()]) {
      if (v && !seen[f].has(v)) { seen[f].add(v); config.lists[f].push({ value: v, active: true }); }
    }
  }
  return config;
}

function evaluate(raw: Record<string, string>, config: any) {
  let v: any = validateAndComputeCandidate(applyLegacyImportTransformations({ ...raw }), config, {});
  const need = NOTES.filter((n) => v.errors[n] && !String(raw[n] ?? '').trim());
  if (need.length) {
    const patched = { ...raw };
    for (const n of need) patched[n] = PH;
    v = validateAndComputeCandidate(applyLegacyImportTransformations(patched), config, {});
    for (const n of need) if (v.sanitized[n] === PH) v.sanitized[n] = '';
  }
  const t: any = applyLegacyImportTransformations({ ...raw } as any);
  const errors: Record<string, string> = {};
  for (const [f, m] of Object.entries(v.errors as Record<string, string>)) {
    if (/^(r1|r2|ob)_(sub_status|note)$/.test(f)) v.sanitized[f] = String(t[f] ?? '').trim();
    else errors[f] = m;
  }
  return { sanitized: v.sanitized, errors };
}

export const codeOf = (r: ParsedRow) => String(r.raw.candidate_code ?? '').trim();

/** Mã -> dòng đầu tiên mang mã đó. */
export function indexRows(rows: ParsedRow[]) {
  const m = new Map<string, ParsedRow>();
  for (const r of rows) { const c = codeOf(r); if (c && !m.has(c)) m.set(c, r); }
  return m;
}

export function rowHash(r: ParsedRow): string {
  const e = Object.entries(r.raw)
    .filter(([k]) => !/time|tenor|working/.test(k) || /^r[12]_time$/.test(k))
    .map(([k, x]) => [k, String(x).trim()]).filter(([, x]) => x !== '').sort();
  return createHash('sha256').update(JSON.stringify(e)).digest('hex');
}

/** `all` = mọi dòng Master (để dựng danh mục); `picked` = các dòng cần tính. */
export function buildItems(all: ParsedRow[], picked: ParsedRow[]): Item[] {
  const loose = looseConfig(all);
  const real = new Map<number, string[]>();
  const strict: any = transformMaster(picked, baseConfig(all));
  for (const e of strict.exceptions) {
    const soft = (e.code === 'E3' && LISTY.test(e.field)) || /^(r1_note|r2_note|ob_note|position)$/.test(e.field);
    if (soft) continue;
    real.set(e.rowNumber, [...(real.get(e.rowNumber) ?? []), `${e.field}: ${e.message}`]);
  }
  return picked.map((r) => {
    const v = evaluate(r.raw, loose);
    const bad = Object.keys(v.errors);
    const why = real.get(r.rowNumber) ?? bad.map((f) => `${f}: ${v.errors[f]}`);
    let created: string | null;
    try { created = importCreatedAt(excelSerialToDateTime(r.raw.created_at ?? '')) as any; } catch { created = null; }
    return {
      code: codeOf(r), row: r.rowNumber, hash: rowHash(r), vals: toDbValues(v.sanitized) as any,
      bad, reject: why.length ? why.join(' | ') : null, created_at: created,
    };
  });
}
