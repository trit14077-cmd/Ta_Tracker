import React from 'react';
import { cleanMoneyInput, groupMoney, moneyInWords } from '../../../shared/money.ts';
import { useLang } from '../i18n.tsx';

/** Ô tiền: hiện 9,500,000 kèm ₫, lưu chuỗi số; dưới ô ghi số tiền bằng chữ. */
export const MoneyField: React.FC<{
  value: string;
  disabled?: boolean;
  className: string;
  onChange: (v: string) => void;
}> = ({ value, disabled, className, onChange }) => {
  const { lang } = useLang();
  const words = moneyInWords(value, lang);

  const change = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    let text = el.value;
    let caret = el.selectionStart ?? text.length;
    // Backspace ngay sau dấu phẩy: trình duyệt chỉ xóa dấu phẩy, nên xóa luôn chữ số đứng trước.
    const shown = groupMoney(value);
    if ((e.nativeEvent as InputEvent).inputType === 'deleteContentBackward' && caret > 0 && shown[caret] === ',' && text === shown.slice(0, caret) + shown.slice(caret + 1)) {
      text = text.slice(0, caret - 1) + text.slice(caret);
      caret -= 1;
    }
    const next = cleanMoneyInput(text);
    const formatted = groupMoney(next);
    // Giữ con trỏ theo số chữ số bên phải nó, vì dấu phẩy được thêm bớt khi gõ.
    if (/^\d*$/.test(next)) {
      const right = text.slice(caret).replace(/\D/g, '').length;
      let pos = formatted.length;
      for (let seen = 0; pos > 0 && seen < right; pos--) if (formatted[pos - 1] !== ',') seen++;
      el.value = formatted;
      el.setSelectionRange(pos, pos);
    }
    onChange(next);
  };

  return (
    <>
      <div className="relative">
        <input type="text" inputMode="numeric" value={groupMoney(value)} disabled={disabled} onChange={change}
          placeholder="VD: 9,500,000" className={`${className} pr-8`} />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500 pointer-events-none" data-no-i18n>₫</span>
      </div>
      {words && <p className="mt-1 text-xs text-slate-500" data-no-i18n>{words}</p>}
    </>
  );
};
