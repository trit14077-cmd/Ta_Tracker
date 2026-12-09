// Tiến độ học của từng người dùng, lưu trong trình duyệt (localStorage), không gửi lên máy chủ.
// Gồm: mục đã tích ở "Bắt đầu", bước đang dừng của từng hướng dẫn, bài đã đọc, phiếu "Bài này có giúp ích không?".
import { useSyncExternalStore } from 'react';

export type TourProgress = { step: number; done: boolean };
export type GuideProgress = {
  checked: string[];
  tours: Record<string, TourProgress>;
  articles: string[];
  votes: Record<string, 'yes' | 'no'>;
};

const EMPTY: GuideProgress = { checked: [], tours: {}, articles: [], votes: {} };
const storageKey = (user: string) => `ta-guide:v1:${user}`;

const cache = new Map<string, GuideProgress>();
const listeners = new Set<() => void>();

function sanitize(raw: unknown): GuideProgress {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<GuideProgress>;
  const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const tours: Record<string, TourProgress> = {};
  for (const [k, v] of Object.entries(r.tours ?? {})) {
    if (v && typeof v === 'object' && typeof (v as TourProgress).step === 'number') {
      tours[k] = { step: Math.max(0, Math.floor((v as TourProgress).step)), done: Boolean((v as TourProgress).done) };
    }
  }
  const votes: Record<string, 'yes' | 'no'> = {};
  for (const [k, v] of Object.entries(r.votes ?? {})) if (v === 'yes' || v === 'no') votes[k] = v;
  return { checked: strs(r.checked), tours, articles: strs(r.articles), votes };
}

export function getProgress(user: string): GuideProgress {
  const hit = cache.get(user);
  if (hit) return hit;
  let value = EMPTY;
  try {
    const raw = localStorage.getItem(storageKey(user));
    if (raw) value = sanitize(JSON.parse(raw));
  } catch {
    // Trình duyệt chặn lưu trữ hoặc dữ liệu hỏng: bắt đầu lại từ trống, không làm hỏng app.
  }
  cache.set(user, value);
  return value;
}

export function updateProgress(user: string, change: (p: GuideProgress) => GuideProgress): void {
  const next = sanitize(change(getProgress(user)));
  cache.set(user, next);
  try {
    localStorage.setItem(storageKey(user), JSON.stringify(next));
  } catch {
    // Không lưu được thì chỉ giữ trong phiên này.
  }
  listeners.forEach((l) => l());
}

export function useProgress(user: string): GuideProgress {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => getProgress(user),
    () => EMPTY,
  );
}

export const markArticleRead = (user: string, id: string) =>
  updateProgress(user, (p) => (p.articles.includes(id) ? p : { ...p, articles: [...p.articles, id] }));

export const toggleChecked = (user: string, id: string) =>
  updateProgress(user, (p) => ({ ...p, checked: p.checked.includes(id) ? p.checked.filter((x) => x !== id) : [...p.checked, id] }));

export const setTourStep = (user: string, id: string, step: number) =>
  updateProgress(user, (p) => ({ ...p, tours: { ...p.tours, [id]: { step, done: p.tours[id]?.done ?? false } } }));

export const finishTour = (user: string, id: string) =>
  updateProgress(user, (p) => ({ ...p, tours: { ...p.tours, [id]: { step: 0, done: true } } }));

export const setVote = (user: string, article: string, vote: 'yes' | 'no') =>
  updateProgress(user, (p) => ({ ...p, votes: { ...p.votes, [article]: vote } }));
