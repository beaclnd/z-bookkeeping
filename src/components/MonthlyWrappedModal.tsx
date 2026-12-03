import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, Sparkles, TrendingDown, TrendingUp, X } from 'lucide-react';
import { api, ApiError } from '../api';
import { dayLabel, money, thisMonth, today } from '../lib/format';
import { cacheAlbum, cacheWrapped, markWrappedDismissed, readCachedAlbum, readCachedWrapped } from '../lib/offline';
import { CONSTELLATION_MAP, STAR_MAP } from '../lib/stars';
import { GOLD, TEAL } from '../lib/wrappedScene';
import { useStore } from '../store';
import type { AlbumItem, MonthlyWrappedData } from '../types';
import { MoonGlyph } from './FamilyMoon';
import { StarGlyph } from './StarGlyphs';
import { RollingMoney, Skeleton } from './ui';
import { ExLibris } from './wrapped/ExLibris';
import { Prism } from './wrapped/Prism';
import { SealIntro, monthCn } from './wrapped/SealIntro';
import { StarDisc } from './wrapped/StarDisc';
import { Tide } from './wrapped/Tide';

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/**
 * 拾光长卷（月度画报）：全屏沉浸的竖向长卷，配色跟随主题（浅色星图纸手卷 / 深色夜空长卷）。
 * 已封存的月份先「拆火漆」再展开；卷中依次是卷首账目、本月星盘、光谱棱镜、生活潮汐、家庭月相与终幕藏书票。
 * 所有动效只动 transform / opacity；静心模式或减少动态效果时跳过拆封仪式与逐个显现
 */
export default function MonthlyWrappedModal({
  open,
  month,
  userId = 0,
  ritual = true,
  onClose,
}: {
  open: boolean;
  month: string;
  userId?: number;
  /** 已封存的月份是否先播放拆火漆（从画报册重温时不再拆封） */
  ritual?: boolean;
  onClose: () => void;
}) {
  const { online, toast, logStarEvent, calm, theme, session } = useStore();
  const uid = session?.user.id ?? 0;
  const [data, setData] = useState<MonthlyWrappedData | null>(() => readCachedWrapped(month, userId));
  const [loading, setLoading] = useState(false);
  const reduced = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const still = calm || reduced;
  const sealed = month < thisMonth();
  const [phase, setPhase] = useState<'seal' | 'opening' | 'open'>(() => (ritual && sealed && !still ? 'seal' : 'open'));
  const [active, setActive] = useState('head');
  const [collected, setCollected] = useState(() => Boolean(readCachedAlbum(uid)?.some((a) => a.month === month)));
  const [busy, setBusy] = useState<'' | 'share' | 'collect'>('');

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const closingRef = useRef(false);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  // 数据：本地缓存秒出 + 线上静默刷新
  useEffect(() => {
    if (!open) return;
    markWrappedDismissed(month);
    const cached = readCachedWrapped(month, userId);
    setData(cached);
    if (!online) return;
    // 拆阅画报是「明察座」的一颗星（只记一次，服务端去重）
    logStarEvent('wrapped', month);
    let alive = true;
    setLoading(!cached);
    api<MonthlyWrappedData>(`/wrapped?month=${month}&userId=${userId}&today=${today()}`)
      .then((res) => {
        if (!alive) return;
        setData(res);
        cacheWrapped(month, userId, res);
      })
      .catch((e) => {
        if (alive && !(e instanceof ApiError && e.status === 0)) toast((e as Error).message || '画报加载失败');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, month, userId, online, toast, logStarEvent]);

  // 入场：整卷淡入；聚焦到火漆（或关闭按钮），关闭后把焦点还给入口
  useLayoutEffect(() => {
    if (!open) return;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closingRef.current = false;
    if (!reduced) rootRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    const focusTarget = rootRef.current?.querySelector<HTMLElement>('.si-seal') ?? closeRef.current;
    // 指针操作打开时不显示焦点环（键盘用户仍可见）
    focusTarget?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    return () => prev?.focus?.({ preventScroll: true });
  }, [open, reduced]);

  const dismiss = useCallback(() => {
    const root = rootRef.current;
    if (!root || closingRef.current) return;
    closingRef.current = true;
    const anim = root.animate(
      [
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
        { opacity: 0, transform: 'translate3d(0, 24px, 0)' },
      ],
      { duration: reduced ? 1 : 240, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' },
    );
    const done = () => onCloseRef.current();
    anim.finished.then(done, done);
  }, [reduced]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dismiss]);

  /** 拆开火漆：蜡封裂开 → 信封淡出 → 长卷自上而下展开 */
  const openSeal = useCallback(
    (x: number, y: number) => {
      setPhase('opening');
      void import('../lib/fx').then((fx) => {
        fx.sparkBurst(x, y, { count: 18, spread: 130, gravity: 70, size: [6, 13], duration: 1100 });
        fx.sparkBurst(x, y, { count: 10, colors: ['#ffb59c', '#e2694c', '#ffd48a'], spread: 70, gravity: 120, size: [4, 8], duration: 1300, delay: 80 });
      });
      timers.current.push(window.setTimeout(() => setPhase('open'), 1550));
    },
    [],
  );
  useEffect(() => {
    if (phase === 'open') closeRef.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  }, [phase]);

  // 篇章显现与进度线：进入视口的篇章才开始逐个浮现（data-pending 由脚本加上，脚本失效时内容直接可见）
  const showChapters = phase !== 'seal';
  useEffect(() => {
    const root = scrollRef.current;
    if (!open || !showChapters || !root || !data || typeof IntersectionObserver === 'undefined') return;
    const chapters = [...root.querySelectorAll<HTMLElement>('[data-ch]')];
    if (!still) chapters.forEach((c) => c.dataset.seen === undefined && (c.dataset.pending = ''));
    const reveal = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          delete el.dataset.pending;
          el.dataset.seen = '';
          reveal.unobserve(el);
        }
      },
      { root, threshold: 0.18 },
    );
    const spy = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive((e.target as HTMLElement).dataset.ch ?? 'head');
      },
      { root, rootMargin: '-45% 0px -50% 0px' },
    );
    chapters.forEach((c) => {
      reveal.observe(c);
      spy.observe(c);
    });
    return () => {
      reveal.disconnect();
      spy.disconnect();
    };
  }, [open, showChapters, data, still]);

  const share = async () => {
    if (!data || busy) return;
    setBusy('share');
    try {
      const { makeShareImage } = await import('../lib/wrappedShare');
      const blob = await makeShareImage(data, theme === 'dark');
      const name = `拾光画报-${month}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `${monthCn(month)}拾光画报` }).catch(() => {});
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast('分享图已保存');
      }
    } catch (e) {
      toast((e as Error).message || '图片生成失败');
    } finally {
      setBusy('');
    }
  };

  const collect = async () => {
    if (!data || busy || collected) return;
    if (!online) {
      toast('联网后才能收进画报册');
      return;
    }
    setBusy('collect');
    try {
      const { item } = await api<{ item: AlbumItem }>('/wrapped/album', 'POST', { month, userId, today: today() });
      const list = (readCachedAlbum(uid) ?? []).filter((a) => a.month !== month);
      cacheAlbum(uid, [...list, item].sort((a, b) => a.month.localeCompare(b.month)));
      setCollected(true);
      navigator.vibrate?.(8);
      // 藏书票缩小、飞向右上角（「我的」页方向），再从原处淡回
      const card = cardRef.current;
      if (card && !still) {
        const fly = card.animate(
          [
            { transform: 'none', opacity: 1 },
            { transform: 'translate3d(30vw, -70vh, 0) scale(0.18) rotate(18deg)', opacity: 0 },
          ],
          { duration: 760, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' },
        );
        fly.finished.then(
          () => card.animate([{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'ease-out' }),
          () => {},
        );
        void import('../lib/fx').then((fx) => fx.dustShower({ count: 22, duration: 2200 }));
      }
      toast('已收进画报册，可在「我的」页翻看');
    } catch (e) {
      toast((e as Error).message || '收藏失败');
    } finally {
      setBusy('');
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const delta = data && data.prevExpense !== null && data.prevExpense > 0 ? data.expense - data.prevExpense : null;
  const hasSpectrum = Boolean(data?.spectrum && data.spectrum.length > 0);
  const showMoon = !calm && Boolean(data && (data.moon || (data.stars && data.stars.length > 0)));
  const chapters: { id: string; label: string }[] = [
    { id: 'head', label: '卷首' },
    { id: 'disc', label: '本月星盘' },
    { id: 'prism', label: '光谱棱镜' },
    { id: 'tide', label: '生活潮汐' },
    ...(showMoon ? [{ id: 'moon', label: '家庭月相' }] : []),
    { id: 'finale', label: '藏书票' },
  ];
  const mo = monthCn(month);
  const breeze = data?.breezeDays ?? 0;
  const txDays = data?.dayMarks ? [...data.dayMarks].filter((c) => c >= '1' && c <= '9').length : (data?.litDays ?? 0);
  const peakWd = data?.peakWeekday;

  return createPortal(
    <div ref={rootRef} className="wr-root" data-still={still || undefined} role="dialog" aria-modal="true" aria-label={`${mo}拾光长卷`}>
      <div className="wr-surface" aria-hidden="true">
        <div className="wr-grain" />
        <div className="wr-sky" />
      </div>
      <button ref={closeRef} type="button" onClick={dismiss} aria-label="合上长卷" className="wr-close">
        <X size={18} aria-hidden="true" />
      </button>

      {phase === 'open' && data && (
        <nav className="wr-thread" aria-label="长卷篇章">
          {chapters.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-label={c.label}
              aria-current={active === c.id ? 'true' : undefined}
              onClick={() => scrollRef.current?.querySelector(`[data-ch="${c.id}"]`)?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })}
            >
              <i />
            </button>
          ))}
        </nav>
      )}

      <div ref={scrollRef} className="wr-scroll" data-phase={phase}>
        {showChapters && (
          <div className="wr-paper">
            {loading || !data ? (
              <div className="space-y-4 px-7 pt-24">
                <Skeleton className="h-8 w-44" />
                <Skeleton className="h-40" />
                <Skeleton className="h-72" />
              </div>
            ) : (
              <>
                {/* 卷首 · 本月账目 */}
                <section data-ch="head" className="wr-ch wr-head">
                  <div className="wr-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
                    ISSUE {month.replace('-', '.')} · 拾光长卷
                  </div>
                  <h1 className="wr-rise font-editorial wr-h1" style={{ '--p': 1 } as CSSProperties}>
                    {mo}
                  </h1>
                  <div className="wr-rise wr-scope" style={{ '--p': 2 } as CSSProperties}>
                    {data.scopeLabel}
                    {data.isLivePreview ? ' · 实时' : ''}
                  </div>
                  <div className="wr-rise wr-ledger" style={{ '--p': 3 } as CSSProperties}>
                    <div className="wr-ledger-k">本月支出</div>
                    <div className="wr-ledger-v num font-editorial">
                      <span>¥</span>
                      <RollingMoney value={data.expense} splitDecimals />
                    </div>
                    <div className="wr-ledger-row">
                      <div>
                        <div className="wr-ledger-k">收入</div>
                        <div className="num wr-ledger-s text-income">+¥{money(data.income)}</div>
                      </div>
                      <div>
                        <div className="wr-ledger-k">结余</div>
                        <div className="num wr-ledger-s">
                          {data.income - data.expense >= 0 ? '+' : '-'}¥{money(Math.abs(data.income - data.expense))}
                        </div>
                      </div>
                    </div>
                    {delta !== null && (
                      <div className="wr-ledger-delta">
                        {delta <= 0 ? <TrendingDown size={15} aria-hidden="true" className="text-income" /> : <TrendingUp size={15} aria-hidden="true" />}
                        <span>
                          {delta <= 0 ? '比上月少花 ' : '比上月多花 '}
                          <b className="num">¥{money(Math.abs(delta))}</b>
                        </span>
                      </div>
                    )}
                  </div>
                  <p className="wr-rise wr-scroll-hint" style={{ '--p': 4 } as CSSProperties}>
                    向下展开长卷
                  </p>
                </section>

                {/* 第一章 · 本月星盘 */}
                <section data-ch="disc" className="wr-ch">
                  <div className="wr-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
                    第一章 · 本月星盘
                  </div>
                  <h2 className="wr-rise wr-h2 font-editorial" style={{ '--p': 1 } as CSSProperties}>
                    你的{mo}星座
                  </h2>
                  <p className="wr-rise wr-sub" style={{ '--p': 2 } as CSSProperties}>
                    记账 <b className="num">{txDays}</b> 天 · 清风 <b className="num">{breeze}</b> 天 · 记下 <b className="num">{data.txCount}</b> 笔
                  </p>
                  {data.dayMarks ? <StarDisc month={month} marks={data.dayMarks} animate={!still} /> : <div className="h-6" />}
                  <div className="wr-legend">
                    <span>
                      <i style={{ background: GOLD.color }} />
                      记过账
                    </span>
                    <span>
                      <i style={{ background: TEAL.color }} />
                      清风日
                    </span>
                    <span>
                      <i className="wr-legend-off" />
                      未点亮
                    </span>
                  </div>
                  <p className="wr-rise wr-note" style={{ '--p': 3 } as CSSProperties}>
                    每天一颗星悬在星盘上，<b>记得越多，星升得越高、越大</b>，与花了多少钱无关。同一周里相邻两天都点亮，就连成一道星线。
                  </p>
                </section>

                {/* 第二章 · 光谱棱镜 */}
                <section data-ch="prism" className="wr-ch">
                  <div className="wr-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
                    第二章 · 光谱棱镜
                  </div>
                  <h2 className="wr-rise wr-h2 font-editorial" style={{ '--p': 1 } as CSSProperties}>
                    {hasSpectrum ? '这个月的光，散成了这些颜色' : '清爽留白的一页账本'}
                  </h2>
                  {hasSpectrum ? (
                    <div className="wr-rise" style={{ '--p': 2 } as CSSProperties}>
                      <Prism spectrum={data.spectrum!} />
                    </div>
                  ) : (
                    <p className="wr-rise wr-note" style={{ '--p': 2 } as CSSProperties}>
                      这个月还没有可公开的分类支出。
                    </p>
                  )}
                  {data.biggestTx && (
                    <div className="wr-rise wr-ticket" style={{ '--p': 3 } as CSSProperties}>
                      <div className="wr-ticket-l">
                        <small>单笔最大 · 票根</small>
                        <div>
                          {data.biggestTx.categoryName}
                          {data.biggestTx.note ? ` · ${data.biggestTx.note}` : ''} · {dayLabel(data.biggestTx.date)}
                        </div>
                      </div>
                      <div className="wr-ticket-r num font-editorial">¥{money(data.biggestTx.amount, { decimals: data.biggestTx.amount % 100 !== 0 })}</div>
                    </div>
                  )}
                </section>

                {/* 第三章 · 生活潮汐 */}
                <section data-ch="tide" className="wr-ch">
                  <div className="wr-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
                    第三章 · 生活潮汐
                  </div>
                  <h2 className="wr-rise wr-h2 font-editorial" style={{ '--p': 1 } as CSSProperties}>
                    一周七天的潮起潮落
                  </h2>
                  <div className="wr-rise wr-tide" style={{ '--p': 2 } as CSSProperties}>
                    <Tide weekdayCounts={data.weekdayCounts ?? [0, 0, 0, 0, 0, 0, 0]} coLitWeekdays={data.coLitWeekdays} />
                  </div>
                  <div className="wr-facts">
                    {peakWd && (
                      <p className="wr-rise" style={{ '--p': 3 } as CSSProperties}>
                        最常记账的是<b>{WEEK[peakWd.weekday]}</b>，这个月的{WEEK[peakWd.weekday]}一共记下 <b className="num">{peakWd.count}</b> 笔。
                      </p>
                    )}
                    {data.peakDay && (
                      <p className="wr-rise" style={{ '--p': 4 } as CSSProperties}>
                        花销最多的一天是 <b>{dayLabel(data.peakDay.date)}</b>，共 <b className="num">¥{money(data.peakDay.total)}</b>。
                      </p>
                    )}
                    {data.familySynergy && (
                      <p className="wr-rise" style={{ '--p': 5 } as CSSProperties}>
                        <span className="wr-twin" aria-hidden="true" />
                        全家一起点亮 <b className="num">{data.familySynergy.familyLitDays}</b> 天
                        {data.familySynergy.coLitDays > 0 ? (
                          <>
                            ，其中 <b className="num">{data.familySynergy.coLitDays}</b> 天家人同频（浪面上的双星）
                          </>
                        ) : null}
                        。
                      </p>
                    )}
                  </div>
                </section>

                {/* 第四章 · 家庭月相与本月的星 */}
                {showMoon && (
                  <section data-ch="moon" className="wr-ch">
                    <div className="wr-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
                      第四章 · 家庭月相
                    </div>
                    <h2 className="wr-rise wr-h2 font-editorial" style={{ '--p': 1 } as CSSProperties}>
                      {data.moon?.full ? '这个月，是一轮满月' : '月亮记得每一天'}
                    </h2>
                    {data.moon && (
                      <div className="wr-rise wr-moon" style={{ '--p': 2 } as CSSProperties}>
                        <div className="wr-moon-orb">
                          <MoonGlyph illumination={data.moon.illumination} full={data.moon.full} size={132} />
                          <span className="wr-moon-shade" aria-hidden="true" />
                        </div>
                        <div className="wr-moon-floor" aria-hidden="true" />
                        <p className="wr-sub num">
                          全家点亮 <b>{data.moon.litDays}</b> / {data.moon.days} 天{data.moon.full ? ' · 满月' : ''}
                        </p>
                      </div>
                    )}
                    {data.stars && data.stars.length > 0 && (
                      <div className="wr-rise wr-stars" style={{ '--p': 3 } as CSSProperties}>
                        <div className="wr-stars-k">这个月点亮了 {data.stars.length} 颗星</div>
                        <div className="wr-stars-list">
                          {data.stars.slice(0, 8).map((st) => {
                            const spec = STAR_MAP.get(st.id);
                            const c = spec ? CONSTELLATION_MAP.get(spec.constellation) : undefined;
                            return (
                              <span key={st.id} className="wr-star-token">
                                <StarGlyph color={c?.color ?? '#f5a32c'} ink={c?.ink} size={18} />
                                {spec?.name ?? '新星'}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {/* 终幕 · 藏书票 */}
                <section data-ch="finale" className="wr-ch wr-finale">
                  <div className="wr-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
                    终幕 · 藏书票
                  </div>
                  <div className="wr-rise" style={{ '--p': 1 } as CSSProperties}>
                    <ExLibris ref={cardRef} data={data} still={still} />
                  </div>
                  <div className="wr-actions">
                    <button type="button" className="wr-btn" onClick={share} disabled={busy === 'share'}>
                      <Download size={16} aria-hidden="true" />
                      {busy === 'share' ? '正在生成…' : '保存为图片'}
                    </button>
                    {sealed ? (
                      <button type="button" className={`wr-btn ${collected ? '' : 'wr-btn-pri'}`} onClick={collect} disabled={busy === 'collect' || collected}>
                        {collected ? <Check size={16} aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
                        {collected ? '已在画报册' : busy === 'collect' ? '正在收藏…' : '收进画报册'}
                      </button>
                    ) : null}
                  </div>
                  <p className="wr-tilt-hint">{sealed ? (still ? '每个月的藏书票，都会排进「我的 · 画报册」' : '拖动卡片，看光在纸面上流动') : '月末封存后，就能把这张藏书票收进画报册'}</p>
                  <button type="button" className="wr-end" onClick={dismiss}>
                    合上长卷
                  </button>
                </section>
              </>
            )}
          </div>
        )}
      </div>

      {phase !== 'open' && (
        <SealIntro month={month} scopeLabel={data?.scopeLabel ?? '全家共享'} opening={phase === 'opening'} onOpen={openSeal} />
      )}
      {phase === 'opening' && (
        <div className="wr-unroll" aria-hidden="true">
          <div className="wr-cover">
            <div className="wr-roller" />
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
