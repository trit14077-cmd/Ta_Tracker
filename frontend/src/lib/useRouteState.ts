// Trạng thái bộ lọc của một màn, luôn khớp với phần sau dấu ? trên địa chỉ.
import { useEffect, useRef, useState } from 'react';
import { baseOfHash, initialQuery, queryOfHash, writeQuery } from './routeQuery.ts';

export function useRouteState<T>(route: string, parse: (query: string) => T, format: (value: T) => string): [T, (patch: Partial<T>) => void] {
  const [value, setValue] = useState<T>(() => parse(initialQuery(route, window.location.hash)));
  useEffect(() => { writeQuery(route, format(value)); }, [route, format, value]);
  // Dán địa chỉ khác hoặc bấm Back khi đang ở màn này. Đang mở ngăn kéo thì Back chỉ đóng ngăn kéo (App.tsx lo).
  const parseRef = useRef(parse);
  parseRef.current = parse;
  useEffect(() => {
    const onRoute = () => {
      if (baseOfHash(window.location.hash) === route && !document.querySelector('[role="dialog"][aria-modal="true"]')) setValue(parseRef.current(queryOfHash(window.location.hash)));
    };
    window.addEventListener('popstate', onRoute);
    return () => window.removeEventListener('popstate', onRoute);
  }, [route]);
  return [value, (patch) => setValue((o) => ({ ...o, ...patch }))];
}
