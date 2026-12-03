import { forwardRef, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { personaColors } from '../../lib/wrappedScene';
import type { MonthlyWrappedData } from '../../types';
import { MoonGlyph } from '../FamilyMoon';
import { FoilStar, MiniConstellation } from './Glyphs';
import { monthCn, yearCn } from './SealIntro';

const REST = 'rotateY(-20deg) rotateX(10deg) rotateZ(1.5deg)';

/**
 * 终幕藏书票：有厚度的卡片，分三层（底纸 / 文字 +18px / 烫金星 +40px）。
 * 手指拖动时卡片随之倾斜、各层产生视差，镭射光泽跟着角度在纸面上流动；松手后回到斜放的姿态
 */
export const ExLibris = forwardRef<HTMLDivElement, { data: MonthlyWrappedData; still: boolean }>(function ExLibris({ data, still }, ref) {
  const cardRef = useRef<HTMLDivElement>(null);
  const holoRef = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const dragging = useRef(false);
  const { color, ink } = personaColors(data.persona.glyph);
  const [y] = data.month.split('-');

  const pose = (e: ReactPointerEvent) => {
    const card = cardRef.current;
    if (!card) return;
    const r = card.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      card.style.transform = `rotateY(${(nx * 26).toFixed(1)}deg) rotateX(${(-ny * 20).toFixed(1)}deg)`;
      if (holoRef.current) holoRef.current.style.transform = `translate3d(${(nx * 26).toFixed(1)}%, ${(ny * 10).toFixed(1)}%, 0)`;
    });
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (still) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    cardRef.current?.setAttribute('data-drag', '');
    pose(e);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging.current) pose(e);
  };
  const onUp = () => {
    if (!dragging.current) return;
    dragging.current = false;
    cancelAnimationFrame(raf.current);
    const card = cardRef.current;
    if (!card) return;
    const from = card.style.transform || REST;
    const anim = card.animate([{ transform: from }, { transform: REST }], { duration: 620, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    holoRef.current?.animate([{ transform: holoRef.current.style.transform || 'none' }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    const done = () => {
      card.style.transform = '';
      if (holoRef.current) holoRef.current.style.transform = '';
      card.removeAttribute('data-drag');
    };
    anim.finished.then(done, done);
  };

  return (
    <div ref={ref} className="exl-wrap" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <div className="exl-floor" aria-hidden="true" />
      <div ref={cardRef} className="exl" data-still={still || undefined} role="img" aria-label={`藏书票：${data.persona.title}。${data.persona.tagline}`}>
        <div className="exl-l exl-edge" />
        <div className="exl-l exl-edge exl-edge-mid" />
        <div className="exl-l exl-base">
          <div className="exl-frame" />
          <div ref={holoRef} className="exl-holo" />
          <div className="exl-lines" />
          <div className="exl-gloss" />
          <div className="exl-owner">{data.scopeLabel === '全家共享' ? '我们家' : data.scopeLabel.replace('的账本', '')} · 拾光</div>
        </div>
        <div className="exl-l exl-stamp-l">
          <div className="exl-stamp font-editorial">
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
