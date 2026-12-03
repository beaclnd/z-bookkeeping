import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { personaColors } from '../../lib/wrappedScene';
import type { MonthlyWrappedData } from '../../types';
import { MoonGlyph } from '../FamilyMoon';
import { useDeckGesture } from './Deck';
import { FoilStar, MiniConstellation } from './Glyphs';
import { monthCn, yearCn } from './SealCover';

/** 静止时斜放的姿态（正面） */
const REST_Y = -20;
const REST_X = 10;
const rad = (d: number) => (d * Math.PI) / 180;

export interface ExLibrisHandle {
  /** 火漆章从镜头前落到票面上 */
  stamp(): void;
}

/**
 * 终幕藏书票：有纸芯厚度的卡片，正面分三层（底纸 / 文字 +18px / 烫金星 +40px），背面是编号、金章与收藏日期。
 * 拖住卡片任意转动：左右不限角度（可整圈翻转）、上下俯仰 ±65°；松手带惯性继续转，停下时吸附到最近的正面或背面。
 * 镭射光泽与地面投影随角度变化。静心模式 / 减少动态效果时没有惯性，松手直接摆正
 */
export const ExLibris = forwardRef<ExLibrisHandle, { data: MonthlyWrappedData; still: boolean; stamped: boolean; backNote: string }>(function ExLibris(
  { data, still, stamped, backNote },
  ref,
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const holoRef = useRef<HTMLDivElement>(null);
  const floorRef = useRef<HTMLDivElement>(null);
  const stampRef = useRef<HTMLDivElement>(null);
  const st = useRef({ ry: REST_Y, rx: REST_X, ry0: 0, rx0: 0, vy: 0, vx: 0, lastX: 0, lastY: 0, lastT: 0, raf: 0 });
  const { color, ink } = personaColors(data.persona.glyph);
  const [y, m] = data.month.split('-');
  const owner = data.scopeLabel === '全家共享' ? '我们家' : data.scopeLabel.replace('的账本', '');

  const pose = () => {
    const s = st.current;
    const card = cardRef.current;
    if (!card) return;
    card.style.transform = `rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg) rotateZ(1.5deg)`;
    if (holoRef.current) holoRef.current.style.transform = `translate3d(${(Math.sin(rad(s.ry)) * 30).toFixed(1)}%, 0, 0)`;
    if (floorRef.current) floorRef.current.style.transform = `translate(-42%, -26px) scaleX(${(0.35 + 0.65 * Math.abs(Math.cos(rad(s.ry)))).toFixed(3)})`;
  };
  useEffect(() => {
    pose();
    const s = st.current;
    return () => cancelAnimationFrame(s.raf);
    // 只在挂载时摆好初始姿态
  }, []);

  /** 松手：带惯性继续转，转速降下来后吸附到最近的正面（-20°）或背面（160°），俯仰回到 10° */
  const coast = () => {
    const s = st.current;
    cancelAnimationFrame(s.raf);
    let last = performance.now();
    const snap = () => {
      const k = Math.round((s.ry - REST_Y) / 180);
      const ty = k * 180 + REST_Y;
      const ay = s.ry;
      const ax = s.rx;
      const t0 = performance.now();
      const dur = still ? 220 : 650;
      const step = (t: number) => {
        const q = Math.min(1, (t - t0) / dur);
        // 带一点回弹的缓出
        const e = still ? 1 - Math.pow(1 - q, 3) : 1 - Math.pow(1 - q, 3) * Math.cos(q * 4.2);
        s.ry = ay + (ty - ay) * e;
        s.rx = ax + (REST_X - ax) * e;
        pose();
        if (q < 1) s.raf = requestAnimationFrame(step);
      };
      s.raf = requestAnimationFrame(step);
    };
    if (still) {
      snap();
      return;
    }
    const spin = (t: number) => {
      const dt = Math.min(48, t - last) / 16.7;
      last = t;
      s.ry += s.vy * dt;
      s.rx = Math.max(-65, Math.min(65, s.rx + s.vx * dt));
      s.vy *= Math.pow(0.955, dt);
      s.vx *= Math.pow(0.85, dt);
      pose();
      if (Math.abs(s.vy) > 0.35) s.raf = requestAnimationFrame(spin);
      else snap();
    };
    s.raf = requestAnimationFrame(spin);
  };

  useDeckGesture(wrapRef, 'xy', {
    down(e) {
      const s = st.current;
      cancelAnimationFrame(s.raf);
      s.ry0 = s.ry;
      s.rx0 = s.rx;
      s.vy = 0;
      s.vx = 0;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      s.lastT = e.timeStamp;
    },
    move(dx, dy, e) {
      const s = st.current;
      const k = Math.max(1, (e.timeStamp - s.lastT) / 16.7);
      s.vy = ((e.clientX - s.lastX) * 0.62) / k;
      s.vx = (-(e.clientY - s.lastY) * 0.45) / k;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      s.lastT = e.timeStamp;
      s.ry = s.ry0 + dx * 0.62;
      s.rx = Math.max(-65, Math.min(65, s.rx0 - dy * 0.45));
      pose();
    },
    end() {
      const s = st.current;
      if (performance.now() - s.lastT > 90) {
        s.vy = 0;
        s.vx = 0;
      }
      coast();
    },
  });

  useImperativeHandle(ref, () => ({
    stamp() {
      const el = stampRef.current;
      const card = cardRef.current;
      if (!el || !card) return;
      // 先把卡片转回正面，章才盖得到票面上
      const s = st.current;
      cancelAnimationFrame(s.raf);
      s.ry = Math.round((s.ry - REST_Y) / 360) * 360 + REST_Y;
      s.rx = REST_X;
      pose();
      if (still) return;
      el.animate(
        [
          { opacity: 0, transform: 'rotate(-34deg) translateZ(160px) scale(2.4)' },
          { opacity: 1, transform: 'rotate(-4deg) translateZ(0) scale(0.92)', offset: 0.7 },
          { opacity: 1, transform: 'rotate(-8deg) translateZ(0) scale(1)' },
        ],
        { duration: 520, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' },
      );
      const base = card.style.transform;
      card.animate([{ transform: base }, { transform: `${base} translateZ(-14px)` }, { transform: base }], { duration: 300, delay: 360 });
    },
  }));

  return (
    <div ref={wrapRef} className="exl-wrap">
      <div ref={floorRef} className="exl-floor" aria-hidden="true" />
      <div ref={cardRef} className="exl" role="img" aria-label={`藏书票：${data.persona.title}。${data.persona.tagline}`}>
        <div className="exl-l exl-edge" />
        <div className="exl-l exl-edge exl-e4" />
        <div className="exl-l exl-edge exl-e3" />
        <div className="exl-l exl-edge exl-e2" />
        <div className="exl-l exl-edge exl-e1" />
        <div className="exl-l exl-back">
          <div className="exl-back-pattern" />
          <div className="exl-back-frame" />
          <div className="exl-back-no num">
            No. {y} · {m}
          </div>
          <div className="exl-back-seal font-editorial">
            拾<br />光
          </div>
          <p className="exl-back-line font-editorial">
            {owner}的{monthCn(data.month)}藏书票
            <br />
            {backNote}
          </p>
          <div className="exl-back-foot">拾光记账 · 一起认真生活</div>
        </div>
        <div className="exl-l exl-base">
          <div className="exl-frame" />
          <div ref={holoRef} className="exl-holo" />
          <div className="exl-lines" />
          <div className="exl-gloss" />
          <div className="exl-owner">{owner} · 拾光</div>
        </div>
        <div className="exl-l exl-stamp-l">
          <div ref={stampRef} className="exl-stamp font-editorial" data-on={stamped || undefined}>
            拾<br />光
          </div>
        </div>
        <div className="exl-l exl-art">
          <div className="exl-art-box">
            {data.dayMarks && <MiniConstellation month={data.month} marks={data.dayMarks} color={color} ink={ink} size={172} className="exl-mini" />}
            <div className="exl-glyph">
              {data.persona.glyph === 'moon' ? (
                <span className="exl-moon">
                  <MoonGlyph illumination={data.moon?.illumination ?? 0.6} full={data.moon?.full} size={92} />
                </span>
              ) : (
                <FoilStar color={color} ink={ink} size={64} />
              )}
            </div>
          </div>
        </div>
        <div className="exl-l exl-text">
          <div className="exl-ex">EX LIBRIS</div>
          <div className="exl-mo font-editorial">
            {yearCn(y)} · {monthCn(data.month)}
          </div>
          <h3 className="exl-title font-editorial">{data.persona.title}</h3>
          {data.persona.basis && <div className="exl-basis num">{data.persona.basis}</div>}
          <p className="exl-tag font-editorial">{data.persona.tagline}</p>
        </div>
      </div>
    </div>
  );
});
