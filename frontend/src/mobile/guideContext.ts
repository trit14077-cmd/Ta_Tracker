// Mở màn Hướng dẫn trên điện thoại từ bất kỳ thanh trên nào (MobileShell cung cấp).
import { createContext, useContext } from 'react';

export const MobileGuideContext = createContext<(() => void) | null>(null);
export const useOpenMobileGuide = () => useContext(MobileGuideContext);

// Mở form đầy đủ (đủ 11 mục, đủ trường): id = sửa hồ sơ đó, null = nhập mới.
export const MobileFullFormContext = createContext<((id: number | null) => void) | null>(null);
export const useOpenFullForm = () => useContext(MobileFullFormContext);
