import { describe, expect, it } from 'vitest';
import { unexplainedError } from '../../frontend/src/services/fnErrorText.ts';
import { translateAll } from '../../frontend/src/i18nNew.ts';

const F = 'Không tạo được hồ sơ.';
describe('báo lỗi khi máy chủ không nói lý do', () => {
  it('nói rõ theo từng trường hợp, luôn giữ câu gốc ở đầu', () => {
    expect(unexplainedError(F, 401)).toBe(`${F} Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại ở tab mới, rồi quay lại đây thử lại.`);
    expect(unexplainedError(F, 502)).toMatch(/^Không tạo được hồ sơ\. Máy chủ đang gặp sự cố \(mã 502\)/);
    expect(unexplainedError(F, 403)).toMatch(/từ chối yêu cầu \(mã 403\)/);
    expect(unexplainedError(F, null)).toMatch(/Không nhận được trả lời từ máy chủ/);
  });
  it('có bản tiếng Anh', () => {
    expect(translateAll(unexplainedError(F, 401))).toMatch(/^Could not create the profile\. Your session has expired\./);
    expect(translateAll(unexplainedError(F, 502))).toMatch(/^Could not create the profile\. The server has a problem \(code 502\)\./);
    expect(translateAll(unexplainedError(F, 403))).toMatch(/refused the request \(code 403\)/);
    expect(translateAll(unexplainedError(F, null))).toMatch(/No reply from the server/);
  });
});
