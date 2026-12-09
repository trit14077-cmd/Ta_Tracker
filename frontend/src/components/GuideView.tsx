// Tab Hướng dẫn (Trung tâm hướng dẫn), riêng với tab Help / Góp ý (báo lỗi, góp ý).
// Bốn phần: Bắt đầu, Hướng dẫn tương tác (chỉ vào màn hình thật), Thư viện bài viết, Hỏi đáp.
// Nội dung nằm ở guide/*.json (chỉ tiếng Việt); phần chữ cố định của giao diện có bản tiếng Anh ở i18nNew.ts.
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ChevronRight, LifeBuoy, PlayCircle, Search, HelpCircle } from 'lucide-react';
import { BTN, SEG, segBtn } from './ui.tsx';
import { useTour } from './GuideTour.tsx';
import type { UserProfile } from '../services/authService.ts';
import {
  ARTICLES, CATEGORIES, CHECKLIST, FAQS, TAB_GROUPS, TAB_GUIDES, TOURS, UPDATED,
  articleById, search, tourById, type Article, type Block, type TabGuide,
} from '../guide/content.ts';
import { markArticleRead, setVote, toggleChecked, useProgress } from '../guide/progress.ts';

type Section = 'start' | 'tutorials' | 'kb' | 'faq';
const SECTIONS: { id: Section; label: string; icon: React.ElementType }[] = [
  { id: 'start', label: 'Bắt đầu', icon: Check },
  { id: 'tutorials', label: 'Hướng dẫn tương tác', icon: PlayCircle },
  { id: 'kb', label: 'Thư viện bài viết', icon: BookOpen },
  { id: 'faq', label: 'Hỏi đáp', icon: HelpCircle },
];

const CARD = 'bg-white rounded-xl border border-[#E6EAF1] shadow-sm';
const KIND_LABEL = { article: 'Bài viết', tour: 'Hướng dẫn', faq: 'Hỏi đáp', tab: 'Tab' } as const;

const scrollTop = () => {
  document.querySelector('.app-main')?.scrollTo({ top: 0 });
  window.scrollTo({ top: 0 });
};

const BlockView: React.FC<{ block: Block; anchor?: string }> = ({ block, anchor }) => {
  switch (block.type) {
    case 'p':
      return <p className="text-sm leading-relaxed text-slate-700">{block.text}</p>;
    case 'h2':
      return <h2 id={anchor} className="pt-3 text-base font-bold text-[#10205E] scroll-mt-4">{block.text}</h2>;
    case 'steps':
      return (
        <ol className="space-y-2">
          {block.items.map((it, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed text-slate-700">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E8ECF8] text-[11px] font-bold text-[#10205E]">{i + 1}</span>
              <span>{it}</span>
            </li>
          ))}
        </ol>
      );
    case 'note':
      return <p className="rounded-md border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-[13px] leading-relaxed text-amber-950">{block.text}</p>;
    case 'info':
      return <p className="rounded-md border-l-4 border-[#10205E] bg-[#F1F4FB] px-3 py-2 text-[13px] leading-relaxed text-slate-800">{block.text}</p>;
    case 'table':
      return (
        <div className="overflow-x-auto rounded-lg border border-[#E6EAF1]">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="bg-slate-50">
                {block.rows[0].map((h, i) => <th key={i} className="px-3 py-2 text-left text-xs font-semibold text-[#56607F]">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {block.rows.slice(1).map((r, i) => (
                <tr key={i} className="border-t border-[#EEF1F6] align-top">
                  {r.map((c, j) => <td key={j} className={`px-3 py-2 text-slate-700 ${j === 0 ? 'font-semibold text-slate-900' : ''}`}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
};

export const GuideView: React.FC<{
  user: UserProfile;
  /** Tên các tab đang hiện trên menu của người dùng (id → tên). Tab không có ở đây thì không hướng dẫn. */
  labels: Record<string, string>;
  onOpenTab: (id: string) => void;
}> = ({ user, labels, onOpenTab }) => {
  const [section, setSection] = useState<Section>('start');
  const [articleId, setArticleId] = useState<string | null>(null);
  const [tabGuideId, setTabGuideId] = useState<string | null>(null);
  const [faqFocus, setFaqFocus] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const progress = useProgress(user.username);
  const { start } = useTour();
  const tabLabel = (id: string) => labels[id] ?? id;
  const tourTabs = useMemo(() => [...new Set(TOURS.map((t) => t.tab ?? 'candidates'))].filter((t) => labels[t]), [labels]);
  const visibleTabs = useMemo(() => TAB_GUIDES.filter((t) => labels[t.id]), [labels]);
  const hits = useMemo(() => search(query, 8, tabLabel), [query, labels]);

  const open = (s: Section, a: string | null = null, t: string | null = null) => {
    setSection(s);
    setArticleId(a);
    setTabGuideId(t);
    setQuery('');
    scrollTop();
  };
  const runTour = (id: string, fromStart = false) => start(id, fromStart);

  const onHit = (kind: (typeof hits)[number]['kind'], id: string) => {
    if (kind === 'article') open('kb', id);
    else if (kind === 'tour') open('tutorials');
    else if (kind === 'tab') open('kb', null, id);
    else {
      setFaqFocus(id);
      open('faq');
    }
  };

  const checkDone = (c: (typeof CHECKLIST)[number]) =>
    progress.checked.includes(c.id) || Boolean(c.tour && progress.tours[c.tour]?.done) || Boolean(c.article && progress.articles.includes(c.article));
  const doneCount = CHECKLIST.filter(checkDone).length;

  return (
    <div className="space-y-4">
      {/* Tìm kiếm + chọn phần */}
      <div className={`${CARD} p-4 space-y-3`}>
        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            placeholder="Tìm: nhập ứng viên, lưu không được, bước tuyển..."
            aria-label="Tìm hướng dẫn"
            className="h-10 w-full rounded-lg border border-[#D5DBE6] bg-white pl-9 pr-3 text-[13px] focus:border-[#10205E] focus:outline-none"
          />
          {query.trim() !== '' && (
            <div className="absolute left-0 right-0 top-11 z-20 overflow-hidden rounded-lg border border-[#D5DBE6] bg-white shadow-lg">
              {hits.length === 0 ? (
                <div className="px-3 py-3 text-[13px] text-slate-500">Không thấy kết quả. Thử từ khác, hoặc gửi câu hỏi ở tab Help / Góp ý.</div>
              ) : (
                hits.map((h) => (
                  <button key={`${h.kind}:${h.id}`} type="button" onClick={() => onHit(h.kind, h.id)} className="flex w-full items-start gap-3 border-b border-[#EEF1F6] px-3 py-2 text-left last:border-0 hover:bg-slate-50">
                    <span className="mt-0.5 shrink-0 rounded bg-[#E8ECF8] px-1.5 py-0.5 text-[10px] font-bold text-[#10205E]">{KIND_LABEL[h.kind]}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-slate-900">{h.title}</span>
                      <span className="block truncate text-xs text-slate-500">{h.hint}</span>
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
        <div className={SEG} role="tablist">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={section === s.id} className={segBtn(section === s.id)} onClick={() => open(s.id)}>
              <s.icon className="h-3.5 w-3.5" />
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'start' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className={`${CARD} p-5 lg:col-span-2`}>
            <div className="flex items-end justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Mới dùng TA Tracker? Làm lần lượt 5 việc này</h3>
                <p className="mt-0.5 text-[13px] text-slate-500">Mỗi việc chỉ vài phút. Tiến độ được nhớ trên trình duyệt này.</p>
              </div>
              <div className="shrink-0 text-xs font-semibold tabular-nums text-[#10205E]">{doneCount}/{CHECKLIST.length}</div>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
              <div className="h-full rounded-full bg-[#10205E] transition-all" style={{ width: `${(doneCount / CHECKLIST.length) * 100}%` }} />
            </div>
            <ul className="mt-4 divide-y divide-[#EEF1F6]">
              {CHECKLIST.map((c) => {
                const done = checkDone(c);
                return (
                  <li key={c.id} className="flex items-center gap-3 py-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={done}
                      aria-label={c.text}
                      onClick={() => toggleChecked(user.username, c.id)}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${done ? 'border-[#10205E] bg-[#10205E] text-white' : 'border-[#B8C1D6] bg-white'}`}
                    >
                      {done && <Check className="h-3.5 w-3.5" />}
                    </button>
                    <span className={`flex-1 text-[13px] ${done ? 'text-slate-500 line-through' : 'text-slate-800'}`}>{c.text}</span>
                    {c.tour && <button type="button" className={BTN.outlineSm} onClick={() => runTour(c.tour!)}>Làm thử</button>}
                    {c.article && <button type="button" className={BTN.outlineSm} onClick={() => open('kb', c.article!)}>Đọc</button>}
                    {c.tab && labels[c.tab] && <button type="button" className={BTN.outlineSm} onClick={() => onOpenTab(c.tab!)}>Mở tab</button>}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="space-y-4">
            <div className={`${CARD} p-5`}>
              <h3 className="text-base font-bold text-slate-900">Vai trò của bạn: {user.role === 'admin' ? 'Admin' : 'PIC'}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-700">
                {user.role === 'admin'
                  ? 'Bạn xem và sửa được mọi hồ sơ, và dùng các tab Cài đặt như Nhập Excel, Drop-list, Không tuyển lại, Tài khoản.'
                  : 'Bạn sửa được hồ sơ của mình và của các PIC đã ủy quyền cho bạn. Hồ sơ của PIC khác bạn chỉ xem.'}
              </p>
              <button type="button" className={`${BTN.outlineSm} mt-3`} onClick={() => open('kb', 'roles')}>Xem bảng quyền</button>
            </div>
            <div className={`${CARD} p-5`}>
              <h3 className="text-base font-bold text-slate-900">Việc hay làm</h3>
              <div className="mt-2 flex flex-col gap-1.5">
                {['create', 'edit', 'stage'].map((id) => (
                  <button key={id} type="button" onClick={() => runTour(id)} className="flex items-center justify-between rounded-md px-2 py-1.5 text-left text-[13px] font-semibold text-[#10205E] hover:bg-slate-50">
                    {tourById(id)?.title}
                    <PlayCircle className="h-4 w-4" />
                  </button>
                ))}
                {labels.help && (
                  <button type="button" onClick={() => onOpenTab('help')} className="flex items-center justify-between rounded-md px-2 py-1.5 text-left text-[13px] font-semibold text-[#10205E] hover:bg-slate-50">
                    Báo lỗi hoặc góp ý
                    <LifeBuoy className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'tutorials' && (
        <div className="space-y-3">
          <p className="text-[13px] leading-relaxed text-slate-600">
            Hướng dẫn tương tác chỉ thẳng vào nút và ô trên màn hình thật. Bạn vẫn bấm, gõ bình thường; hướng dẫn không tự sửa dữ liệu. Bấm Esc để thoát bất cứ lúc nào.
          </p>
          {tourTabs.map((tab) => {
            const list = TOURS.filter((t) => (t.tab ?? 'candidates') === tab);
            const isOpen = openTabs.includes(tab);
            return (
              <div key={tab} className="border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpenTabs((o) => (o.includes(tab) ? o.filter((x) => x !== tab) : [...o, tab]))} className="flex flex-1 items-center gap-2 rounded-md px-1 py-1.5 text-left hover:bg-slate-50">
                    <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
                    <span className="text-sm font-bold text-[#10205E]">{tabLabel(tab)}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{list.length}</span>
                  </button>
                  <button type="button" className="shrink-0 text-xs font-semibold text-slate-500 underline-offset-2 hover:text-[#10205E] hover:underline" onClick={() => open('kb', null, tab)}>Xem hướng dẫn tab</button>
                </div>
                {isOpen && (
                <div className="mt-2 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                  {list.map((t) => {
                    const p = progress.tours[t.id];
                    const resuming = p && !p.done && p.step > 0;
                    return (
                      <div key={t.id} className={`${CARD} flex flex-col p-3.5`}>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-900">{t.title}</h4>
                          {p?.done ? (
                            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Đã xong</span>
                          ) : resuming ? (
                            <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Đang dở</span>
                          ) : null}
                        </div>
                        <p className="mt-1 line-clamp-2 flex-1 text-[13px] text-slate-600">{t.desc}</p>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="text-xs text-slate-500">{t.steps.length} bước · {t.minutes} phút</span>
                          <div className="flex items-center gap-2">
                            {t.article && (
                              <button type="button" className="text-xs font-semibold text-slate-500 underline-offset-2 hover:text-[#10205E] hover:underline" onClick={() => open('kb', t.article!)}>Đọc bài</button>
                            )}
                            {resuming && <button type="button" className={BTN.outlineSm} onClick={() => runTour(t.id, true)}>Từ đầu</button>}
                            <button type="button" className={BTN.primarySm} onClick={() => runTour(t.id)}>{resuming ? 'Tiếp tục' : p?.done ? 'Làm lại' : 'Bắt đầu'}</button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {section === 'kb' && (
        <KnowledgeBase
          user={user}
          labels={labels}
          visibleTabs={visibleTabs}
          articleId={articleId}
          tabGuideId={tabGuideId}
          onOpen={open}
          onOpenTab={onOpenTab}
          onTour={runTour}
        />
      )}

      {section === 'faq' && (
        <div className="space-y-4">
          {FAQS.map((g) => (
            <div key={g.group} className={`${CARD} p-5`}>
              <h3 className="text-sm font-bold text-[#10205E]">{g.group}</h3>
              <div className="mt-2 divide-y divide-[#EEF1F6]">
                {g.items.map((it, i) => {
                  const k = `${g.group}#${i}`;
                  return (
                    <details key={`${k}:${faqFocus === k}`} open={faqFocus === k} className="group py-2.5">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[13px] font-semibold text-slate-900">
                        {it.q}
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-90" />
                      </summary>
                      <p className="mt-2 text-[13px] leading-relaxed text-slate-700">{it.a}</p>
                      {it.article && articleById(it.article) && (
                        <button type="button" className="mt-2 text-xs font-semibold text-[#10205E] underline" onClick={() => open('kb', it.article!)}>
                          Đọc bài: {articleById(it.article)!.title}
                        </button>
                      )}
                    </details>
                  );
                })}
              </div>
            </div>
          ))}
          {labels.help && (
            <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-4`}>
              <div className="text-[13px] text-slate-700">Chưa thấy câu trả lời? Gửi câu hỏi hoặc báo lỗi để nhóm hỗ trợ xử lý.</div>
              <button type="button" className={BTN.primarySm} onClick={() => onOpenTab('help')}>Mở Help / Góp ý</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const KnowledgeBase: React.FC<{
  user: UserProfile;
  labels: Record<string, string>;
  visibleTabs: TabGuide[];
  articleId: string | null;
  tabGuideId: string | null;
  onOpen: (s: Section, a?: string | null, t?: string | null) => void;
  onOpenTab: (id: string) => void;
  onTour: (id: string) => void;
}> = ({ user, labels, visibleTabs, articleId, tabGuideId, onOpen, onOpenTab, onTour }) => {
  const article = articleId ? articleById(articleId) : undefined;
  const tabGuide = tabGuideId ? visibleTabs.find((t) => t.id === tabGuideId) : undefined;

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
      <nav className={`${CARD} h-fit p-3 text-[13px]`} aria-label="Danh mục bài viết">
        <button type="button" onClick={() => onOpen('kb')} className={`mb-2 w-full rounded-md px-2 py-1.5 text-left font-semibold ${!article && !tabGuide ? 'bg-[#E8ECF8] text-[#10205E]' : 'text-slate-700 hover:bg-slate-50'}`}>Tất cả bài viết</button>
        {CATEGORIES.map((c) => (
          <div key={c.id} className="mb-2">
            <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-[#56607F]">{c.name}</div>
            {ARTICLES.filter((a) => a.cat === c.id).map((a) => (
              <button key={a.id} type="button" onClick={() => onOpen('kb', a.id)} className={`block w-full rounded-md px-2 py-1.5 text-left ${a.id === articleId ? 'bg-[#E8ECF8] font-semibold text-[#10205E]' : 'text-slate-700 hover:bg-slate-50'}`}>{a.title}</button>
            ))}
          </div>
        ))}
        <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-[#56607F]">Từng tab trong app</div>
        {TAB_GROUPS.map((g, gi) => {
          const items = visibleTabs.filter((t) => t.group === gi);
          if (!items.length) return null;
          return (
            <div key={g} className="mb-1">
              <div className="px-2 pt-1 text-[11px] text-slate-400">{g}</div>
              {items.map((t) => (
                <button key={t.id} type="button" onClick={() => onOpen('kb', null, t.id)} className={`block w-full rounded-md px-2 py-1.5 text-left ${t.id === tabGuideId ? 'bg-[#E8ECF8] font-semibold text-[#10205E]' : 'text-slate-700 hover:bg-slate-50'}`}>{labels[t.id]}</button>
              ))}
            </div>
          );
        })}
      </nav>

      <div className="min-w-0">
        {article ? (
          <ArticleView user={user} article={article} onOpen={onOpen} onOpenTab={onOpenTab} onTour={onTour} />
        ) : tabGuide ? (
          <TabGuideView guide={tabGuide} title={labels[tabGuide.id]} onOpenTab={onOpenTab} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {ARTICLES.map((a) => (
              <button key={a.id} type="button" onClick={() => onOpen('kb', a.id)} className={`${CARD} p-4 text-left hover:border-[#10205E]`}>
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#56607F]">{CATEGORIES.find((c) => c.id === a.cat)?.name}</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">{a.title}</div>
                <div className="mt-1 text-[13px] text-slate-600">{a.summary}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const ArticleView: React.FC<{
  user: UserProfile;
  article: Article;
  onOpen: (s: Section, a?: string | null, t?: string | null) => void;
  onOpenTab: (id: string) => void;
  onTour: (id: string) => void;
}> = ({ user, article, onOpen, onOpenTab, onTour }) => {
  const progress = useProgress(user.username);
  const idx = ARTICLES.findIndex((a) => a.id === article.id);
  const prev = ARTICLES[idx - 1];
  const nextA = ARTICLES[idx + 1];
  const h2s = article.blocks.map((b, i) => ({ b, i })).filter((x) => x.b.type === 'h2');
  const vote = progress.votes[article.id];

  useEffect(() => {
    markArticleRead(user.username, article.id);
  }, [user.username, article.id]);

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_200px]">
      <article className={`${CARD} min-w-0 space-y-3 p-5 md:p-6`}>
        <div className="text-xs text-slate-500">
          {CATEGORIES.find((c) => c.id === article.cat)?.name} · Cập nhật lần cuối: {UPDATED}
        </div>
        <h2 className="text-xl font-extrabold tracking-tight text-slate-900">{article.title}</h2>
        {article.tour && tourById(article.tour) && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#D5DBE6] bg-[#F1F4FB] px-3 py-2.5">
            <PlayCircle className="h-5 w-5 shrink-0 text-[#10205E]" />
            <span className="flex-1 text-[13px] text-slate-800">Muốn làm thử trên màn hình thật? Có hướng dẫn tương tác cho bài này.</span>
            <button type="button" className={BTN.primarySm} onClick={() => onTour(article.tour!)}>Làm thử</button>
          </div>
        )}
        {article.blocks.map((b, i) => <BlockView key={i} block={b} anchor={`art-h2-${i}`} />)}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EEF1F6] pt-4 text-[13px] text-slate-700">
          <span className="font-semibold">Bài này có giúp ích không?</span>
          <button type="button" className={vote === 'yes' ? `${BTN.outlineSm} !border-[#10205E] !bg-[#E8ECF8]` : BTN.outlineSm} onClick={() => setVote(user.username, article.id, 'yes')}>Có</button>
          <button type="button" className={vote === 'no' ? `${BTN.outlineSm} !border-[#10205E] !bg-[#E8ECF8]` : BTN.outlineSm} onClick={() => setVote(user.username, article.id, 'no')}>Chưa rõ</button>
          {vote === 'yes' && <span className="text-emerald-700">Cảm ơn bạn!</span>}
          {vote === 'no' && (
            <span>
              Hãy hỏi ở <button type="button" className="font-semibold text-[#10205E] underline" onClick={() => onOpenTab('help')}>Help / Góp ý</button> để chúng tôi sửa bài.
            </span>
          )}
        </div>

        {article.related.length > 0 && (
          <div className="pt-2">
            <div className="text-xs font-bold uppercase tracking-wide text-[#56607F]">Bài liên quan</div>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {article.related.map((id) => articleById(id)).filter((a): a is Article => Boolean(a)).map((a) => (
                <button key={a.id} type="button" className={BTN.outlineSm} onClick={() => onOpen('kb', a.id)}>{a.title}</button>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-between gap-3 pt-2">
          {prev ? <button type="button" className={BTN.outlineSm} onClick={() => onOpen('kb', prev.id)}><ArrowLeft className="h-3.5 w-3.5" />{prev.title}</button> : <span />}
          {nextA ? <button type="button" className={BTN.outlineSm} onClick={() => onOpen('kb', nextA.id)}>{nextA.title}<ArrowRight className="h-3.5 w-3.5" /></button> : <span />}
        </div>
      </article>

      {h2s.length > 1 && (
        <aside className="hidden xl:block">
          <div className={`${CARD} sticky top-4 p-3 text-[13px]`}>
            <div className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wide text-[#56607F]">Trong bài này</div>
            {h2s.map(({ b, i }) => (
              <button key={i} type="button" className="block w-full rounded px-1 py-1 text-left text-slate-700 hover:bg-slate-50" onClick={() => document.getElementById(`art-h2-${i}`)?.scrollIntoView({ behavior: 'smooth' })}>
                {(b as { text: string }).text}
              </button>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
};

const FLOW_LABELS = ['Bạn nhập', 'Hệ thống kiểm tra', 'Lưu tại', 'Ai xem'];

const TabGuideView: React.FC<{ guide: TabGuide; title: string; onOpenTab: (id: string) => void }> = ({ guide, title, onOpenTab }) => (
  <article className={`${CARD} space-y-4 p-5 md:p-6`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="text-xs text-slate-500">Tab · {guide.whoText}</div>
        <h2 className="text-xl font-extrabold tracking-tight text-slate-900">{title}</h2>
        <p className="mt-1 text-[13px] text-slate-600">{guide.purpose}</p>
      </div>
      {guide.id !== 'guide' && <button type="button" className={BTN.primarySm} onClick={() => onOpenTab(guide.id)}>Mở tab</button>}
    </div>
    <div>
      <h3 className="text-sm font-bold text-[#10205E]">Làm được những việc gì</h3>
      <ul className="mt-2 space-y-3">
        {guide.jobs.map((j) => (
          <li key={j.title}>
            <div className="text-[13px] font-semibold text-slate-900">{j.title}</div>
            <div className="text-[13px] text-slate-600">{j.desc}</div>
            {j.steps && <div className="mt-1.5"><BlockView block={{ type: 'steps', items: j.steps }} /></div>}
            {j.warn && <div className="mt-1.5"><BlockView block={{ type: 'note', text: j.warn }} /></div>}
          </li>
        ))}
      </ul>
    </div>
    <div>
      <h3 className="text-sm font-bold text-[#10205E]">Dữ liệu đi từ đâu đến đâu</h3>
      <dl className="mt-2 divide-y divide-[#EEF1F6] rounded-lg border border-[#E6EAF1] text-[13px]">
        {FLOW_LABELS.map((l, i) => (
          <div key={l} className="grid grid-cols-[130px_1fr] gap-3 px-3 py-2">
            <dt className="font-semibold text-slate-900">{l}</dt>
            <dd className="text-slate-700">{guide.flow[i]}</dd>
          </div>
        ))}
      </dl>
    </div>
  </article>
);
