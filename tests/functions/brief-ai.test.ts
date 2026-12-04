// Task 31: Edge brief-ai – kiểm tra yêu cầu, chặn lượt, đọc phản hồi Gemini.
import { describe, expect, it } from 'vitest';
import { canAccessPic, gate, geminiError, geminiRequest, geminiText, parseRequest, usage } from '../../supabase/functions/brief-ai/logic.ts';
import { DEFAULT_BRIEF_AI } from '../../shared/briefAi.ts';
import { canAccessPic as saveAccess } from '../../supabase/functions/records-save/logic.ts';

const cv = 'HRIS Consultant tại Talentnet từ 02/2024, triển khai hệ thống cho 20 khách hàng.';

describe('brief-ai', () => {
  it('kiểm tra yêu cầu', () => {
    expect(parseRequest({ op: 'status' })).toEqual({ ok: true, req: { op: 'status' } });
    expect(parseRequest({ op: 'write', record_id: 5, cv, notes: ' x ', confirmed: true })).toEqual({ ok: true, req: { op: 'write', record_id: 5, cv, notes: 'x', confirmed: true } });
    const msg = (b: unknown) => (parseRequest(b) as { ok: false; error: { message: string } }).error.message;
    expect(msg(null)).toContain('Thiếu');
    expect(msg({ op: 'x' })).toContain('không hợp lệ');
    expect(msg({ op: 'write', record_id: 0, cv, confirmed: true })).toContain('hồ sơ');
    expect(msg({ op: 'write', record_id: 1, cv: 'ngắn', confirmed: true })).toContain('quá ngắn');
    expect(msg({ op: 'write', record_id: 1, cv: 'a'.repeat(30_001), confirmed: true })).toContain('quá dài');
    expect(msg({ op: 'write', record_id: 1, cv })).toContain('xác nhận');
  });

  it('lượt và chặn', () => {
    const u = usage(DEFAULT_BRIEF_AI, true, 3);
    expect(u).toEqual({ configured: true, enabled: true, limit: 20, used: 3, remaining: 17 });
    expect(gate(u)).toBeNull();
    expect(gate(usage(DEFAULT_BRIEF_AI, false, 0))?.code).toBe('AI_NOT_CONFIGURED');
    expect(gate(usage({ ...DEFAULT_BRIEF_AI, enabled: false }, true, 0))?.code).toBe('AI_DISABLED');
    const full = usage(DEFAULT_BRIEF_AI, true, 25);
    expect(full.remaining).toBe(0);
    expect(gate(full)).toMatchObject({ status: 429, code: 'AI_DAILY_LIMIT' });
  });

  it('yêu cầu và phản hồi Gemini', () => {
    const g = geminiRequest('gemini-flash-latest', 'P');
    expect(g.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent');
    expect(g.body.contents[0].parts[0].text).toBe('P');
    expect(geminiText({ candidates: [{ content: { parts: [{ text: 'nghĩ', thought: true }, { text: '- A\n' }, { text: '- B' }] } }] })).toBe('- A\n- B');
    expect(geminiText({})).toBe('');
    expect(geminiError(429).code).toBe('AI_QUOTA');
    expect(geminiError(404).code).toBe('AI_BAD_REQUEST');
    expect(geminiError(403).code).toBe('AI_KEY_INVALID');
    expect(geminiError(500).code).toBe('AI_UNAVAILABLE');
  });

  it('quyền hồ sơ giống hệt records-save', () => {
    const actors = [
      { id: '1', role: 'admin' as const, pic_code: null },
      { id: '2', role: 'pic' as const, pic_code: 'A' },
      { id: '3', role: 'pic' as const, pic_code: 'A', managed_pics: ['B'] },
      { id: '4', role: 'pic' as const, pic_code: null },
    ];
    for (const a of actors) for (const pic of ['A', 'B', 'C', '', null, 5]) expect(canAccessPic(a, pic)).toBe(saveAccess(a, pic));
  });
});
