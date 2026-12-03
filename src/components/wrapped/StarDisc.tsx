import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { GOLD, TEAL, layoutSpiral, linksOf, parseMarks, type DayNode } from '../../lib/wrappedScene';
import { useDeckGesture } from './Deck';

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/** 星的分布半径与盘面半径（px） */
const R = 118;
const DISC = 134;

/**
 * 本月星盘：真正的 CSS 3D 场景。
 * - 盘面倾斜 58°，每天一颗光球悬在盘上，记得越多升得越高、越大；光柱垂到盘面，盘面上有落点与投影
 * - 光球与光柱始终正对屏幕（反向旋转抵消盘面的倾斜与转动）
 * - 左右拖动转动星盘（松手带惯性），平时缓缓自转；点一颗星看那天记了几笔
 * - 翻到这一页时星星按日期依次升起；全部只动 transform / opacity，静心模式或减少动态效果时直接呈现最终状态
 */
export function StarDisc({ month, marks, animate, active }: { month: string; marks: string; animate: boolean; active: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const gid = useId().replace(/:/g, '');
  const [sel, setSel] = useState(-1);
  const { nodes, links, peak } = useMemo(() => {
    const days = parseMarks(marks);
    const nodes = layoutSpiral(days, R, month);
    let peak = -1;
    nodes.forEach((d, i) => {
      if (d.state === 'lit' && (peak < 0 || d.n > nodes[peak].n)) peak = i;
    });
    return { nodes, links: linksOf(month, days), peak };
  }, [marks, month]);

  // 翻到这一页才依次升起；离开后复位，下次翻回来再升一遍（data-pending 由脚本加上：脚本失效时星星直接可见）
  useEffect(() => {
    const el = ref.current;
    if (!el || !animate) return;
    if (!active) {
      delete el.dataset.play;
      el.dataset.pending = '';
      return;
    }
    const id = requestAnimationFrame(() => {
      delete el.dataset.pending;
      el.dataset.play = '';
    });
    return () => cancelAnimationFrame(id);
  }, [active, animate]);
  useEffect(() => {
    if (!active) setSel(-1);
  }, [active]);

  // 转动：角度写进 --spin，盘面正转、光球与光柱反转；拖动时跟手，松手带惯性，平时每秒自转约 4°
  const spin = useRef({ rot: -18, v: 0, rot0: 0, lastX: 0, lastT: 0, dragging: false });
  const selRef = useRef(sel);
  selRef.current = sel;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--spin', `${spin.current.rot}deg`);
    if (!active || !animate) return;
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const s = spin.current;
      const dt = Math.min(48, t - last) / 16.7;
      last = t;
      if (!s.dragging) {
        s.v = Math.abs(s.v) > 0.02 ? s.v * Math.pow(0.95, dt) : 0;
        s.rot += s.v * dt + (selRef.current < 0 && s.v === 0 ? 0.07 * dt : 0);
        el.style.setProperty('--spin', `${s.rot.toFixed(2)}deg`);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, animate]);
  useDeckGesture(ref, 'x', {
    down(e) {
      const s = spin.current;
      s.v = 0;
      s.rot0 = s.rot;
      s.lastX = e.clientX;
      s.lastT = e.timeStamp;
    },
    move(dx, _dy, e) {
      const s = spin.current;
      s.dragging = true;
      s.v = ((e.clientX - s.lastX) * 0.5) / Math.max(1, (e.timeStamp - s.lastT) / 16.7);
      s.lastX = e.clientX;
      s.lastT = e.timeStamp;
      s.rot = s.rot0 + dx * 0.5;
      ref.current?.style.setProperty('--spin', `${s.rot.toFixed(2)}deg`);
    },
    end() {
      const s = spin.current;
      s.dragging = false;
      if (!animate) s.v = 0;
    },
  });
  const firstWd = new Date(`${month}-01T00:00:00`).getDay();
  const mo = Number(month.slice(5));

  const on = (d: DayNode) => d.state === 'lit' || d.state === 'breeze';
  const colorOf = (d: DayNode) => (d.state === 'breeze' ? TEAL : GOLD);
  const lastIdx = nodes.length - 1 - [...nodes].reverse().findIndex((d) => d.state !== 'future');
  let order = 0;

  return (
    <div
      ref={ref}
      className="sd"
      data-still={animate ? undefined : ''}
      aria-hidden="true"
      onClick={(e) => {
        const hit = (e.target as Element).closest<HTMLElement>('[data-day]');
        const i = hit ? Number(hit.dataset.day) : -1;
        setSel((s) => (i === s ? -1 : i));
      }}
    >
      <div className="sd-floor" />
      <div className="sd-stage">
        <div className="sd-plane" style={{ width: DISC * 2, height: DISC * 2, marginLeft: -DISC, marginTop: -DISC }}>
          <div className="sd-slab" />
          <div className="sd-slab sd-slab-mid" />
          <svg className="sd-face" viewBox={`${-DISC} ${-DISC} ${DISC * 2} ${DISC * 2}`} width={DISC * 2} height={DISC * 2}>
            <defs>
              <linearGradient id={`${gid}d`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="sd-s1" />
                <stop offset="1" className="sd-s2" />
              </linearGradient>
              <filter id={`${gid}b`} x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="1.8" />
              </filter>
            </defs>
            <circle r={DISC - 0.6} fill={`url(#${gid}d)`} className="sd-rim" />
            <circle r={DISC - 3} className="sd-rim-hi" />
            {[R * 0.36, R * 0.72, R * 1.06].map((r, i) => (
              <circle key={r} r={r} className="sd-ring" strokeDasharray={i === 1 ? '2 4' : undefined} />
            ))}
            {Array.from({ length: 24 }, (_, k) => {
              const a = (k / 24) * Math.PI * 2;
              const r0 = DISC - (k % 2 ? 6 : 10);
              const r1 = DISC - 2;
              return <line key={k} x1={Math.cos(a) * r0} y1={Math.sin(a) * r0} x2={Math.cos(a) * r1} y2={Math.sin(a) * r1} className="sd-tick" />;
            })}
            <polyline points={nodes.map((d) => `${d.u.toFixed(1)},${d.v.toFixed(1)}`).join(' ')} className="sd-path" />
            {nodes.map((d) =>
              d.state === 'future' ? (
                <circle key={d.day} cx={d.u} cy={d.v} r={2.6} className="sd-future" />
              ) : !on(d) ? (
                <circle key={d.day} cx={d.u} cy={d.v} r={2.2} className="sd-off" />
              ) : (
                <g key={d.day}>
                  <ellipse cx={d.u + 3} cy={d.v - 2} rx={6 + d.n * 0.5} ry={6 + d.n * 0.5} className="sd-shadow" filter={`url(#${gid}b)`} />
                  <circle cx={d.u} cy={d.v} r={2.6} fill={colorOf(d).color} opacity={0.85} />
                </g>
              ),
            )}
          </svg>

          {links.map(([a, b], i) => {
            const p = nodes[a];
            const q = nodes[b];
            const du = q.u - p.u;
            const dv = q.v - p.v;
            const dh = q.h - p.h;
            const flat = Math.hypot(du, dv);
            const len = Math.hypot(flat, dh);
            const yaw = (Math.atan2(dv, du) * 180) / Math.PI;
            const pitch = (Math.atan2(dh, flat) * 180) / Math.PI;
            const breeze = p.state === 'breeze' || q.state === 'breeze';
            const style = {
              width: len,
              transform: `translate3d(${p.u.toFixed(1)}px, ${p.v.toFixed(1)}px, ${p.h.toFixed(1)}px) rotateZ(${yaw.toFixed(1)}deg) rotateY(${(-pitch).toFixed(1)}deg)`,
              '--c': breeze ? TEAL.color : GOLD.color,
              '--k': i,
            } as CSSProperties;
            return (
              <span key={`${a}-${b}`}>
                <i className={`sd-link${breeze ? ' sd-link-breeze' : ''}`} style={style} />
                {/* 十字交叉的第二片：任何角度看过去星线都不会因侧对镜头而消失 */}
                <i className={`sd-link${breeze ? ' sd-link-breeze' : ''}`} style={{ ...style, transform: `${style.transform} rotateX(90deg)` }} />
              </span>
            );
          })}

          {nodes.map((d, i) => {
            if (!on(d)) return null;
            const c = colorOf(d);
            const size = d.state === 'breeze' ? 11 : 10 + d.n * 2.4;
            const k = order++;
            const detail = `${mo}月${d.day}日 ${WEEK[(firstWd + d.day - 1) % 7]} · ${d.state === 'breeze' ? '清风日，一笔没花' : `记了 ${d.n} 笔`}${i === peak ? ' · 最亮' : ''}`;
            const label = i === sel ? detail : sel >= 0 ? '' : i === peak ? `${d.day}日 · 最亮` : i === 0 ? '1日' : i === lastIdx ? `${d.day}日` : '';
            return (
              <div
                key={d.day}
                className="sd-node"
                style={{ transform: `translate3d(${d.u.toFixed(1)}px, ${d.v.toFixed(1)}px, 0)`, '--h': `${d.h.toFixed(1)}px`, '--k': k, '--c': c.color, '--ci': c.ink, '--d': `${size}px` } as CSSProperties}
              >
                <div className="sd-yaw">
                  <div className="sd-pillar">
                    <i />
                  </div>
                </div>
                <div className="sd-lift">
                  <div className="sd-bill">
                    <span className="sd-orb" data-sel={i === sel || undefined} />
                    <button type="button" className="sd-hit" data-day={i} tabIndex={-1} aria-label={detail} />
                    {label && <span className={`sd-label${i === sel ? ' sd-label-sel' : i === peak ? ' sd-label-peak' : ''}`}>{label}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
