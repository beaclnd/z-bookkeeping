import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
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
import { Deck, useDeckGesture, type DeckHandle, type DeckPage } from './wrapped/Deck';
import { ExLibris, type ExLibrisHandle } from './wrapped/ExLibris';
import { MoonPhase } from './wrapped/MoonPhase';
import { Prism } from './wrapped/Prism';
import { SealCover, monthCn } from './wrapped/SealCover';
import { StarDisc } from './wrapped/StarDisc';
import { Tide } from './wrapped/Tide';
import { haptic } from '../lib/haptics';

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// 记下最近一次按下的位置：画报从入口处展开
let lastPress: { x: number; y: number } | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => (lastPress = { x: e.clientX, y: e.clientY }), { capture: true, passive: true });
}

/** 用服务端的收藏状态校正本地画报册缓存（「我的」页的收藏数、画报册离线时都读它） */
function syncAlbumCache(uid: number, month: string, item: AlbumItem | null) {
  const list = readCachedAlbum(uid);
  if (!list && !item) return;
  const rest = (list ?? []).filter((a) => a.month !== month);
  const next = item ? [...rest, item].sort((a, b) => a.month.localeCompare(b.month)) : rest;
  if (list && next.length === list.length && next.every((a, i) => a === list[i] || JSON.stringify(a) === JSON.stringify(list[i]))) return;
  cacheAlbum(uid, next);
}

type Props = {
  open: boolean;
  month: string;
  userId?: number;
  /** 已封存的月份是否先「拆火漆」（从画报册重温时不再拆封） */
  ritual?: boolean;
  onClose: () => void;
};

/**
 * 拾光画报（月度画报）：全屏的「台历」，上滑翻页、下滑回看，配色跟随主题（浅色星图纸 / 深色夜空）。
 * 已封存的月份第一页是火漆封面，上滑即拆封；之后依次是账目卡、本月星盘、光谱棱镜、生活潮汐、家庭月相与藏书票，每页都能上手玩。
 * 每次打开都从第一页开始（关闭即卸载，不保留上次的状态）
 */
export default function MonthlyWrappedModal(props: Props) {
  if (!props.open || typeof document === 'undefined') return null;
  return <WrappedDeck {...props} />;
}

function WrappedDeck({ month, userId = 0, ritual = true, onClose }: Props) {
  const { online, toast, logStarEvent, calm, theme, session } = useStore();
  const uid = session?.user.id ?? 0;
  const [data, setData] = useState<MonthlyWrappedData | null>(() => readCachedWrapped(month, userId));
  const [loading, setLoading] = useState(false);
  const reduced = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const still = calm || reduced;
  const sealed = month < thisMonth();
  const hasCover = ritual && sealed && !still;
  // 收藏状态以服务端为准（随画报一起返回）；离线或旧缓存没有这个字段时才看本地画报册缓存
  const [albumItem, setAlbumItem] = useState<AlbumItem | null>(() => {
    const cached = readCachedWrapped(month, userId);
    if (cached && cached.album !== undefined) return cached.album;
    return readCachedAlbum(uid)?.find((a) => a.month === month) ?? null;
  });
  const [busy, setBusy] = useState<'' | 'share' | 'collect'>('');
  const [act, setAct] = useState({ cur: 0, peek: -1 });
  const [flipped, setFlipped] = useState(false);
  const [fit, setFit] = useState(1);

  const rootRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<DeckHandle>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const exlRef = useRef<ExLibrisHandle>(null);
  const opened = useRef(false);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 数据：本地缓存秒出 + 线上静默刷新
  useEffect(() => {
    markWrappedDismissed(month);
    if (!online) return;
    // 拆阅画报是「明察座」的一颗星（只记一次，服务端去重）
    logStarEvent('wrapped', month);
    let alive = true;
    setLoading(!readCachedWrapped(month, userId));
    api<MonthlyWrappedData>(`/wrapped?month=${month}&userId=${userId}&today=${today()}`)
      .then((res) => {
        if (!alive) return;
        setData(res);
        cacheWrapped(month, userId, res);
        if (res.album !== undefined) {
          setAlbumItem(res.album);
          syncAlbumCache(uid, month, res.album);
        }
      })
      .catch((e) => {
        if (alive && !(e instanceof ApiError && e.status === 0)) toast((e as Error).message || '画报加载失败');
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [month, userId, online, toast, logStarEvent]);

  // 矮屏 / 窄屏：整页内容等比缩小，保证一页放得下
  useLayoutEffect(() => {
    const measure = () => setFit(clamp(Math.min(window.innerHeight / 800, window.innerWidth / 390), 0.72, 1));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // 入场：从按下的位置展开（不从全透明淡入）；聚焦到火漆或关闭按钮，关闭后把焦点还给入口
  useLayoutEffect(() => {
    const root = rootRef.current;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closingRef.current = false;
    if (root && !reduced) {
      const p = lastPress ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      root.style.transformOrigin = `${p.x}px ${p.y}px`;
      root.animate(
        [
          { transform: 'scale(0.82)', opacity: 0.35, borderRadius: '28px' },
          { transform: 'none', opacity: 1, borderRadius: '0px' },
        ],
        { duration: 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
    }
    const focusTarget = root?.querySelector<HTMLElement>('.wd-pg[data-cur] .si-seal') ?? closeRef.current;
    // 指针操作打开时不显示焦点环（键盘用户仍可见）
    focusTarget?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    return () => prev?.focus?.({ preventScroll: true });
  }, [reduced]);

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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return dismiss();
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        deckRef.current?.go(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        deckRef.current?.go(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dismiss]);

  /** 封面：裂开程度跟着上滑进度（前 30% 进度裂开，之后整页翻走） */
  const onProgress = useCallback(
    (from: number, dir: 1 | -1, p: number) => {
      if (!hasCover || from !== 0 || dir !== 1 || opened.current) return;
      coverRef.current?.style.setProperty('--c', clamp(p / 0.3).toFixed(3));
    },
    [hasCover],
  );
  const onCommit = useCallback(
    (from: number) => {
      if (!hasCover || from !== 0 || opened.current) return;
      opened.current = true;
      const cover = coverRef.current;
      cover?.style.setProperty('--c', '1');
      const r = cover?.querySelector('.si-seal')?.getBoundingClientRect();
      const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
      const y = r ? r.top + r.height / 2 : window.innerHeight / 2;
      haptic('select');
      void import('../lib/fx').then((fx) => {
        fx.sparkBurst(x, y, { count: 18, spread: 130, gravity: 70, size: [6, 13], duration: 1100 });
        fx.sparkBurst(x, y, { count: 10, colors: ['#ffb59c', '#e2694c', '#ffd48a'], spread: 70, gravity: 120, size: [4, 8], duration: 1300, delay: 80 });
      });
    },
    [hasCover],
  );
  const onActive = useCallback((cur: number, peek: number) => setAct({ cur, peek }), []);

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
    if (!data || busy || albumItem) return;
    if (!online) {
      toast('联网后才能收进画报册');
      return;
    }
    setBusy('collect');
    try {
      const { item } = await api<{ item: AlbumItem }>('/wrapped/album', 'POST', { month, userId, today: today() });
      syncAlbumCache(uid, month, item);
      setAlbumItem(item);
      // 画报缓存里的收藏状态也一并更新，离线再打开时不会退回「未收藏」
      setData((d) => {
        if (!d) return d;
        const next = { ...d, album: item };
        cacheWrapped(month, userId, next);
        return next;
      });
      haptic('success');
      exlRef.current?.stamp();
      if (!still) void import('../lib/fx').then((fx) => fx.dustShower({ count: 22, duration: 2200 }));
      toast('已收进画报册，可在「我的」页翻看');
    } catch (e) {
      toast((e as Error).message || '收藏失败');
    } finally {
      setBusy('');
    }
  };

  const mo = monthCn(month);
  const [yy, mm] = month.split('-');
  const scopeLabel = data?.scopeLabel ?? '全家共享';

  // ---------- 组装各页 ----------
  const pages: DeckPage[] = [];
  const isOn = (i: number) => i === act.cur || i === act.peek;
  const add = (id: string, label: string, node: (on: boolean) => ReactNode) => {
    const i = pages.length;
    pages.push({ id, label, node: node(isOn(i)) });
  };

  if (hasCover) {
    add('cover', `${mo}画报封面`, () => (
      <SealCover ref={coverRef} month={month} scopeLabel={scopeLabel} onOpen={() => deckRef.current?.go(1, 950)} />
    ));
  }

  if (!data) {
    add('loading', loading || online ? '正在加载' : '暂时看不到', () =>
      loading || online ? (
        <div className="wp wp-center" aria-busy="true">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="mt-4 h-48 w-full" />
          <Skeleton className="mt-4 h-24 w-full" />
        </div>
      ) : (
        <div className="wp">
          <p className="wr-note">离线时暂时看不到这期画报，联网后再打开就好。</p>
        </div>
      ),
    );
  } else {
    const delta = data.prevExpense !== null && data.prevExpense > 0 ? data.expense - data.prevExpense : null;
    const hasSpectrum = Boolean(data.spectrum && data.spectrum.length > 0);
    const showMoon = !calm && Boolean(data.moon || (data.stars && data.stars.length > 0));
    const breeze = data.breezeDays ?? 0;
    const txDays = data.dayMarks ? [...data.dayMarks].filter((c) => c >= '1' && c <= '9').length : data.litDays;
    const peakWd = data.peakWeekday;
    const barMax = Math.max(1, data.expense, data.prevExpense ?? 0);
    const backNote = albumItem
      ? `收藏于 ${albumItem.collectedOn.slice(0, 4)} 年 ${Number(albumItem.collectedOn.slice(5, 7))} 月 ${Number(albumItem.collectedOn.slice(8, 10))} 日`
      : sealed
        ? '已封存，等你收进画报册'
        : '这个月还在书写中';

    add('head', '卷首 · 本月账目', (on) => (
      <div className="wp">
        <div className="wd-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
          ISSUE {month.replace('-', '.')} · 卷首
        </div>
        <h1 className="wd-rise font-editorial wr-h1" style={{ '--p': 1 } as CSSProperties}>
          {mo}
        </h1>
        <div className="wd-rise wr-scope" style={{ '--p': 2 } as CSSProperties}>
          {data.scopeLabel}
          {data.isLivePreview ? ' · 实时' : ''}
        </div>
        <div className="wd-rise wl-wrap" style={{ '--p': 3 } as CSSProperties}>
          <button type="button" className="wl" data-flip={flipped || undefined} aria-pressed={flipped} onClick={() => setFlipped((f) => !f)}>
            <span className="wl-face">
              <span className="wr-ledger-k">本月支出</span>
              <span className="wr-ledger-v num font-editorial">
                <span>¥</span>
                <RollingMoney key={on ? 'on' : 'off'} value={on ? data.expense : 0} splitDecimals />
              </span>
              <span className="wr-ledger-row">
                <span>
                  <span className="wr-ledger-k">收入</span>
                  <span className="num wr-ledger-s text-income">+¥{money(data.income)}</span>
                </span>
                <span>
                  <span className="wr-ledger-k">结余</span>
                  <span className="num wr-ledger-s">
                    {data.income - data.expense >= 0 ? '+' : '-'}¥{money(Math.abs(data.income - data.expense))}
                  </span>
                </span>
              </span>
              {delta !== null && (
                <span className="wr-ledger-delta">
                  {delta <= 0 ? <TrendingDown size={15} aria-hidden="true" className="text-income" /> : <TrendingUp size={15} aria-hidden="true" />}
                  <span>
                    {delta <= 0 ? '比上月少花 ' : '比上月多花 '}
                    <b className="num">¥{money(Math.abs(delta))}</b>
                  </span>
                </span>
              )}
              <span className="wl-hint">点按翻面 ↻</span>
            </span>
            <span className="wl-face wl-back">
              <span className="wr-ledger-k">和上个月比</span>
              <span className="wl-bars num">
                {data.prevExpense !== null && (
                  <span>
                    <i style={{ height: `${Math.max(6, (data.prevExpense / barMax) * 76)}px` }} />
                    上月
                    <b>¥{money(data.prevExpense, { decimals: false })}</b>
                  </span>
                )}
                <span data-cur="">
                  <i style={{ height: `${Math.max(6, (data.expense / barMax) * 76)}px` }} />
                  本月
                  <b>¥{money(data.expense, { decimals: false })}</b>
                </span>
              </span>
              <span className="wl-line">
                记下 <b className="num">{data.txCount}</b> 笔 · 点亮 <b className="num">{data.litDays}</b> 天
              </span>
              {data.peakDay && (
                <span className="wl-line">
                  花得最多的一天：<b>{dayLabel(data.peakDay.date)}</b>
                </span>
              )}
              {data.biggestTx && (
                <span className="wl-line">
                  单笔最大：{data.biggestTx.categoryName}
                  {data.biggestTx.note ? ` · ${data.biggestTx.note}` : ''} <b className="num">¥{money(data.biggestTx.amount, { decimals: data.biggestTx.amount % 100 !== 0 })}</b>
                </span>
              )}
              <span className="wl-hint">再点翻回 ↻</span>
            </span>
          </button>
        </div>
      </div>
    ));

    add('disc', '第一章 · 本月星盘', (on) => (
      <div className="wp">
        <div className="wd-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
          第一章 · 本月星盘
        </div>
        <h2 className="wd-rise wr-h2 font-editorial" style={{ '--p': 1 } as CSSProperties}>
          你的{mo}星座
        </h2>
        <p className="wd-rise wr-sub" style={{ '--p': 2 } as CSSProperties}>
          记账 <b className="num">{txDays}</b> 天 · 清风 <b className="num">{breeze}</b> 天 · 记下 <b className="num">{data.txCount}</b> 笔
        </p>
        {data.dayMarks ? <StarDisc month={month} marks={data.dayMarks} animate={!still} active={on} /> : <div className="h-6" />}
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
        <p className="wd-rise wp-gesture" style={{ '--p': 4 } as CSSProperties}>
          左右拖动转动星盘 · 点一颗星看那天
        </p>
        <p className="wd-rise wr-note" style={{ '--p': 5 } as CSSProperties}>
          记得越多，星升得越高、越大，与花了多少钱无关；同一周相邻两天都点亮，就连成一道星线。
        </p>
      </div>
    ));

    add('prism', '第二章 · 光谱棱镜', () => (
      <div className="wp">
        <div className="wd-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
          第二章 · 光谱棱镜
        </div>
        <h2 className="wd-rise wr-h2 font-editorial" style={{ '--p': 1 } as CSSProperties}>
          {hasSpectrum ? (
            <>
              这个月的光，
              <br />
              散成了这些颜色
            </>
          ) : (
            '清爽留白的一页账本'
          )}
        </h2>
        {hasSpectrum ? (
          <>
            <div className="wd-rise" style={{ '--p': 2 } as CSSProperties}>
              <Prism spectrum={data.spectrum!} />
            </div>
            <p className="wd-rise wp-gesture" style={{ '--p': 4 } as CSSProperties}>
              左右拖动转动棱镜，光扫到哪一色就看哪一类
            </p>
          </>
        ) : (
          <p className="wd-rise wr-note" style={{ '--p': 2 } as CSSProperties}>
            这个月还没有可公开的分类支出。
          </p>
        )}
      </div>
    ));

    add('tide', '第三章 · 生活潮汐', () => (
      <div className="wp">
        <div className="wd-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
          第三章 · 生活潮汐
        </div>
        <h2 className="wd-rise wr-h2 font-editorial" style={{ '--p': 1 } as CSSProperties}>
          一周七天的潮起潮落
        </h2>
        <div className="wd-rise wr-tide" style={{ '--p': 2 } as CSSProperties}>
          <Tide weekdayCounts={data.weekdayCounts ?? [0, 0, 0, 0, 0, 0, 0]} coLitWeekdays={data.coLitWeekdays} />
        </div>
        <p className="wd-rise wp-gesture" style={{ '--p': 3 } as CSSProperties}>
          手指在浪上左右划，浮标漂到那一天
        </p>
        <div className="wr-facts">
          {peakWd && (
            <p className="wd-rise" style={{ '--p': 4 } as CSSProperties}>
              最常记账的是<b>{WEEK[peakWd.weekday]}</b>，这个月的{WEEK[peakWd.weekday]}一共记下 <b className="num">{peakWd.count}</b> 笔。
            </p>
          )}
          {data.familySynergy && (
            <p className="wd-rise" style={{ '--p': 5 } as CSSProperties}>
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
      </div>
    ));

    if (showMoon) {
      add('moon', '第四章 · 家庭月相', (on) => (
        <div className="wp">
          <div className="wd-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
            第四章 · 家庭月相
          </div>
          <h2 className="wd-rise wr-h2 font-editorial" style={{ '--p': 1 } as CSSProperties}>
            {data.moon?.full ? '这个月，是一轮满月' : '月亮记得每一天'}
          </h2>
          {data.moon && data.moonMarks ? (
            <>
              <div className="wd-rise" style={{ '--p': 2 } as CSSProperties}>
                <MoonPhase month={month} marks={data.moonMarks} moon={data.moon} active={on} animate={!still} />
              </div>
              <p className="wd-rise wp-gesture" style={{ '--p': 3 } as CSSProperties}>
                左右拖动，让这个月从 1 日走到月末
              </p>
            </>
          ) : data.moon ? (
            <div className="wd-rise wr-moon" style={{ '--p': 2 } as CSSProperties}>
              <div className="wr-moon-orb">
                <MoonGlyph illumination={data.moon.illumination} full={data.moon.full} size={132} />
              </div>
              <p className="wr-sub num">
                全家点亮 <b>{data.moon.litDays}</b> / {data.moon.days} 天
              </p>
            </div>
          ) : null}
          {data.stars && data.stars.length > 0 && (
            <div className="wd-rise wr-stars" style={{ '--p': 4 } as CSSProperties}>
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
        </div>
      ));
    }

    add('finale', '终幕 · 藏书票', () => (
      <div className="wp wp-finale">
        <div className="wd-rise eyebrow" style={{ '--p': 0 } as CSSProperties}>
          终幕 · 藏书票
        </div>
        <div className="wd-rise" style={{ '--p': 1 } as CSSProperties}>
          <ExLibris ref={exlRef} data={data} still={still} stamped={Boolean(albumItem)} backNote={backNote} />
        </div>
        <div className="wr-actions">
          <button type="button" className="wr-btn" onClick={share} disabled={busy === 'share'}>
            <Download size={16} aria-hidden="true" />
            {busy === 'share' ? '正在生成…' : '保存为图片'}
          </button>
          {sealed ? (
            albumItem ? (
              <button type="button" className="wr-btn" disabled>
                <Check size={16} aria-hidden="true" />
                已在画报册
              </button>
            ) : (
              <HoldButton busy={busy === 'collect'} still={still} onDone={collect} onShort={() => toast('按住久一点，火漆章才会落下')} />
            )
          ) : null}
        </div>
        <p className="wr-tilt-hint">
          {sealed ? (albumItem ? '拖住卡片任意转动，翻到背面看看' : '拖住卡片任意转动 · 按住按钮把火漆章盖上') : '拖住卡片任意转动 · 月末封存后就能收进画报册'}
        </p>
        <button type="button" className="wr-end" onClick={dismiss}>
          合上画报
        </button>
      </div>
    ));
  }

  return createPortal(
    <div
      ref={rootRef}
      className="wr-root wd-root"
      data-still={still || undefined}
      style={{ '--fit': fit } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label={`${mo}拾光画报`}
    >
      <Deck ref={deckRef} pages={pages} still={still} cover={hasCover} onProgress={onProgress} onCommit={onCommit} onActive={onActive} />
      <button ref={closeRef} type="button" onClick={dismiss} aria-label="合上画报" className="wr-close">
        <X size={18} aria-hidden="true" />
      </button>
      <span className="sr-only">
        {yy} 年 {Number(mm)} 月画报，上下滑动或使用方向键翻页
      </span>
    </div>,
    document.body,
  );
}

/** 按住盖章收藏：按住约 0.9 秒进度走满才收藏；键盘回车 / 空格直接收藏 */
function HoldButton({ busy, still, onDone, onShort }: { busy: boolean; still: boolean; onDone: () => void; onShort: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const anim = useRef<Animation | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useDeckGesture(ref, 'hold', {});

  const start = () => {
    if (busy || anim.current) return;
    const fill = fillRef.current;
    if (!fill) return;
    haptic('tap');
    const a = fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: still ? 600 : 900, easing: 'linear', fill: 'forwards' });
    anim.current = a;
    a.finished.then(
      () => {
        anim.current = null;
        a.cancel();
        doneRef.current();
      },
      () => {},
    );
  };
  const stop = () => {
    const a = anim.current;
    if (!a) return;
    anim.current = null;
    const t = Number(a.currentTime ?? 0);
    a.cancel();
    if (t < 600) onShort();
  };
  useEffect(() => () => anim.current?.cancel(), []);

  return (
    <button
      ref={ref}
      type="button"
      className="wr-btn wr-btn-pri wr-hold"
      disabled={busy}
      onPointerDown={(e) => {
        if (e.isPrimary && e.button === 0) start();
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail === 0) doneRef.current();
      }}
    >
      <span ref={fillRef} className="wr-hold-fill" aria-hidden="true" />
      <Sparkles size={16} aria-hidden="true" />
      <span>{busy ? '正在收藏…' : '按住盖章收藏'}</span>
    </button>
  );
}
