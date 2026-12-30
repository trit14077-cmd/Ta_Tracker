// Đầu trang có ảnh nền cho mọi tab (sếp yêu cầu 04/12: giống tab Tổng quan, OverviewHome.tsx).
// Ảnh tòa nhà phủ xanh đậm #00447C: đậm ở mép trên (nối thanh trên cùng) và bên trái (chữ luôn đọc được),
// nhạt dần sang phải, mép dưới mờ dần vào nền trang. Tab nào có sẵn số chính thì truyền kpis (thẻ kính mờ).
import { useLang } from '../i18n.tsx';
import { translateAll } from '../i18nNew.ts';
import React, { createContext, useContext, useEffect } from 'react';
import buildingUrl from '../assets/supra-building.jpg';

export type HeroKpi = { label: string; value: string | number };

/** App.tsx giữ thẻ số của tab đang mở; màn hình nào có số thì gọi useHeroKpis. */
export const HeroKpiContext = createContext<(kpis: HeroKpi[] | undefined) => void>(() => {});

/** Đưa thẻ số lên đầu trang; rời màn hình thì gỡ. Chỉ cập nhật khi nhãn/số đổi. */
export function useHeroKpis(kpis: HeroKpi[] | undefined): void {
  const set = useContext(HeroKpiContext);
  const key = kpis ? JSON.stringify(kpis) : '';
  useEffect(() => {
    set(key ? (JSON.parse(key) as HeroKpi[]) : undefined);
  }, [key, set]);
  useEffect(() => () => set(undefined), [set]);
}

/**
 * Chỗ trống trong đầu trang để một màn hình đặt khối riêng lên ảnh nền (vd. 6 thẻ bước tuyển của màn Ứng viên),
 * giống tab Tổng quan đặt thẻ kính mờ trên ảnh. App.tsx giữ phần tử và cờ "đang dùng".
 */
export const HeroSlotContext = createContext<{
  el: HTMLElement | null; titleEl: HTMLElement | null; setFilled: (on: boolean) => void;
}>({
  el: null,
  titleEl: null,
  setFilled: () => {},
});

/** Trả về phần tử để createPortal vào đầu trang; trong lúc màn hình còn mở, đầu trang dùng nền liền như Tổng quan. */
export function useHeroSlot(): HTMLElement | null {
  const { el, setFilled } = useContext(HeroSlotContext);
  useEffect(() => {
    setFilled(true);
    return () => setFilled(false);
  }, [setFilled]);
  return el;
}

/** Chỗ trống trên thanh trên cùng để màn Ứng viên đặt ô tìm; null khi chưa có. */
export function useHeroTitleSlot(): HTMLElement | null {
  return useContext(HeroSlotContext).titleEl;
}

export const PageHero: React.FC<{
  title: string;
  description?: string;
  kpis?: HeroKpi[];
  /** Phần tử chỗ trống (HeroSlotContext); filled = có màn hình đang đặt khối vào. */
  slotRef?: (el: HTMLDivElement | null) => void;
  filled?: boolean;
  /** Tên và mô tả đã nằm trên thanh trên cùng (màn Ứng viên): chỉ giữ nền ảnh cho khối thẻ, không có thẻ thì ẩn hẳn. */
  compact?: boolean;
}> = ({ title, description, kpis, slotRef, filled, compact }) => {
  // Chỉ hiện một ngôn ngữ: tiếng Việt, hoặc tiếng Anh khi chọn English.
  const { lang } = useLang();
  const en = translateAll(title);
  return (
  <section
    // Tràn sát thanh trên cùng và sidebar: bù padding p-3 md:p-6 của <main> (App.tsx).
    className={`-mx-3 -mt-3 md:-mx-6 md:-mt-6 mb-3 md:mb-4 px-3 md:px-6 ${compact ? (filled ? 'pt-2 pb-3' : 'hidden') : `pt-5 md:pt-6 ${filled ? 'pb-5 md:pb-6' : 'pb-10 md:pb-12'}`} text-white bg-cover bg-[center_38%]`}
    style={{
      // Có khối thẻ trên ảnh: nền liền tới mép dưới như Tổng quan (OverviewHome.tsx), không mờ dần vào nền trang.
      backgroundImage: filled
        ? `linear-gradient(180deg, rgba(0,68,124,1) 0%, rgba(0,68,124,0) 26%), linear-gradient(90deg, rgba(0,68,124,.84) 0%, rgba(0,68,124,.55) 45%, rgba(0,68,124,.2) 100%), url(${buildingUrl})`
        : `linear-gradient(180deg, rgba(243,246,249,0) 72%, rgba(243,246,249,1) 100%), linear-gradient(180deg, rgba(0,68,124,1) 0%, rgba(0,68,124,0) 30%), linear-gradient(90deg, rgba(0,68,124,.88) 0%, rgba(0,68,124,.6) 45%, rgba(0,68,124,.25) 100%), url(${buildingUrl})`,
    }}
  >
    {!compact && <h2 className="text-2xl md:text-3xl font-extrabold leading-tight tracking-[-0.02em]" data-no-i18n>{lang === 'en' ? en : title}</h2>}
    {!compact && description && <p className="mt-1 text-sm text-white/80 max-w-3xl">{description}</p>}
    {kpis && kpis.length > 0 && (
      <div className="-mx-3 mt-4 flex gap-2 overflow-x-auto px-3 pb-1 md:mx-0 md:flex-wrap md:gap-3 md:overflow-visible md:px-0 md:pb-0">
        {kpis.map((k) => (
          <div key={k.label} className="min-w-[124px] shrink-0 rounded-xl border border-white/20 bg-brand/45 backdrop-blur-md px-3.5 py-2.5 md:min-w-[140px] md:px-4 md:py-3">
            <div className="text-xs text-white/75">{k.label}</div>
            <div className="mt-0.5 text-2xl font-extrabold tabular-nums" data-no-i18n>{typeof k.value === 'number' ? k.value.toLocaleString('vi-VN') : k.value}</div>
          </div>
        ))}
      </div>
    )}
    <div ref={slotRef} className={filled ? (compact ? '' : 'mt-5') : 'hidden'} />
  </section>
  );
};

/** Một dòng mô tả dưới tên tab (tab Tổng quan có đầu trang riêng). */
export const PAGE_DESCRIPTIONS: Record<string, string> = {
  candidates: 'Hồ sơ ứng viên, lọc theo người phụ trách, vị trí, điểm làm việc và trạng thái.',
  tasks: 'Việc cần làm của bạn và của nhóm.',
  calendar: 'Lịch phỏng vấn và nhận việc.',
  targets: 'Chỉ tiêu tuyển dụng theo kỳ.',
  import_excel: 'Nhập dữ liệu ứng viên từ file Excel / CSV.',
  reports: 'Báo cáo tuyển dụng theo TA.',
  follow_wd: 'Theo dõi nhân sự đã nhận việc (Joined).',
  droplist: 'Danh mục Drop-list và cài đặt hệ thống.',
  audit: 'Nhật ký thay đổi dữ liệu.',
  users: 'Quản trị tài khoản người dùng.',
  seat_codes: 'Tạo và cấp mã ghế.',
  cnb_ob: 'Chốt danh sách ngày 25 và kiểm hồ sơ.',
  bonus: 'Bonus hàng tháng: Referral, Sign-on, TA.',
  interview_flow: 'Quy trình tuyển dụng và ma trận phỏng vấn.',
  hiring_operation: 'JD và điều kiện từng vị trí theo site.',
  jd_pages: 'Trang cho ứng viên đọc JD và nộp hồ sơ ngay.',
  hiring_requests: 'Yêu cầu tuyển khối văn phòng / quản lý theo phòng ban: phễu tự đếm từ hồ sơ được gắn, On time rate, Time to fill, Accept offer rate.',
  ctv: 'Danh sách, hồ sơ, hiệu quả và trả tiền cho cộng tác viên.',
  ffm: 'Tỷ lệ lấp vị trí theo tuần, tổng hợp và so theo tháng.',
  rehire: 'Danh sách ứng viên không nên tuyển lại.',
  dc_hub: 'Hub và nhân sự theo từng DC: nghỉ việc, thuyên chuyển, thăng tiến.',
};
