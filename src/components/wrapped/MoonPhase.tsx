import { useEffect, useRef, useState } from 'react';
import { FULL_MOON_RATIO } from '../../lib/stars';
import type { MoonInfo } from '../../types';
import { MoonGlyph } from '../FamilyMoon';
import { useDeckGesture } from './Deck';
import { haptic } from '../../lib/haptics';

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * 家庭月相：左右拖动让时间流过这个月，月亮随全家点亮的天数一点点变圆；下面一排小珠是每一天。
 * 翻到这一页时自动从 1 日走到月末（或今天）；静心模式 / 减少动态效果时直接停在最后一天
 */
export function MoonPhase({ month, marks, moon, active, animate }: { month: string; marks: string; moon: MoonInfo; active: boolean; animate: boolean }) {
  const days = [...marks];
  const lastDay = Math.max(1, days.filter((c) => c !== '-').length);
  const [day, setDay] = useState(lastDay);
  const boxRef = useRef<HTMLDivElement>(null);
  const from = useRef(lastDay);
  const stepPx = useRef(8);

  useEffect(() => {
    if (!active || !animate) {
      setDay(lastDay);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const k = easeOut(Math.min(1, (t - start) / 1800));
      setDay(Math.max(1, Math.round(lastDay * k)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, animate, lastDay]);

  useDeckGesture(boxRef, 'x', {
    down() {
      from.current = day;
      const w = boxRef.current?.clientWidth ?? 300;
      stepPx.current = Math.max(6, w / Math.max(10, days.length));
    },
    move(dx) {
      const n = Math.max(1, Math.min(lastDay, from.current + Math.round(dx / stepPx.current)));
      setDay((d) => {
        if (d !== n) haptic('tick');
        return n;
      });
    },
  });

  const lit = days.slice(0, day).filter((c) => c === '1').length;
  const target = Math.ceil(days.length * FULL_MOON_RATIO);
  const atEnd = day >= lastDay;
  const illumination = atEnd ? moon.illumination : Math.min(1, lit / target);
  const full = atEnd ? moon.full : lit >= target;
  const firstWd = new Date(`${month}-01T00:00:00`).getDay();
  const mo = Number(month.slice(5));

  return (
    <div ref={boxRef} className="mp">
      <div className="mp-orb">
        <span className="mp-halo" style={{ opacity: 0.25 + illumination * 0.75 }} />
        <MoonGlyph illumination={illumination} full={full} size={150} />
        <span className="mp-shade" aria-hidden="true" />
      </div>
      <div className="mp-floor" aria-hidden="true" />
      <p className="mp-cap num" aria-live="polite">
        {mo}月{day}日 {WEEK[(firstWd + day - 1) % 7]} · 全家已点亮 <b>{lit}</b> 天{full ? ' · 满月' : ''}
      </p>
      <div
        className="mp-beads"
        style={{ gridTemplateColumns: `repeat(${Math.ceil(days.length / 3)}, 1fr)` }}
        onClick={(e) => {
          const b = (e.target as Element).closest<HTMLElement>('[data-d]');
          if (b) setDay(Math.min(lastDay, Number(b.dataset.d)));
        }}
      >
        {days.map((c, i) => (
          <i key={i} data-d={i + 1} data-lit={(i < day && c === '1') || undefined} data-future={c === '-' || undefined} data-cur={i + 1 === day || undefined} />
        ))}
      </div>
    </div>
  );
}
