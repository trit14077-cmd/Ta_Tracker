// Mở màn Hướng dẫn trên điện thoại từ bất kỳ thanh trên nào (MobileShell cung cấp).
import { createContext, useContext } from 'react';

export const MobileGuideContext = createContext<(() => void) | null>(null);
export const useOpenMobileGuide = () => useContext(MobileGuideContext);
