import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { greeting } from '../lib/format';
import {
  BRAND_DISSOLVE_MS,
  CURTAIN_LEAD,
  CURTAIN_MS,
  GREET_TAKEOFF_DELAY,
  INTRO_MIN,
  bootPhase,
  introTier,
  markIntroSeen,
  onPageReady,
  releaseIntroHold,
  sinceBoot,
} from '../lib/boot';
import { BrandAnchor } from './Brand';

/**
 * 已登录开场：「问候 + 光幕升起」。
 * 与 index.html 静态壳同构、同相位（--ag-t）：React 接管时画面纹丝不动。
 * - 目标页面在下方照常渲染（不阻塞、不影响 LCP）；页面就绪且达到档位的最短停留后，光幕升起：
 *   徽标光晕向外倾泻 → 幕布带着发光的下沿自下而上抬起，光带扫过页面 → 问候语飞落到首页标题处与之重合
 * - 轻点任意处跳过停留；全程 WAAPI 合成器动画；结束后写入档位记录并卸载
 */
/**
 * 在问候语当前所在位置放一个外观完全一致的克隆体（fixed 定位、无 CSS 动画、独立合成层），供飞行动画使用。
 * 布局盒以问候语的视觉中心与未缩放尺寸还原，视觉上与原元素逐像素重合。
 */
function makeFlyer(g: HTMLElement, host: HTMLElement) {
  // 以精确的视觉尺寸反推未缩放尺寸（offsetWidth 会取整，造成亚像素跳动）
  const r = g.getBoundingClientRect();
  const w = r.width / 0.72;
  const h = r.height / 0.72;
  const el = g.cloneNode(true) as HTMLElement;
  el.removeAttribute('id');
  el.className = 'brand-greet on intro-flyer';
  Object.assign(el.style, {
    left: `${r.left + r.width / 2 - w / 2}px`,
    top: `${r.top + r.height / 2 - h / 2}px`,
    width: `${w}px`,
    height: `${h}px`,
  });
  host.appendChild(el);
  return el;
}

export default function Intro({ onDone }: { onDone: () => void }) {
  const { session } = useStore();
  const [phase] = useState(bootPhase);
  const rootRef = useRef<HTMLDivElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const greetRef = useRef<HTMLParagraphElement>(null);
  const edgeRef = useRef<HTMLSpanElement>(null);
  const skipRef = useRef<() => void>(() => {});
  const text = session ? `${greeting()}，${session.user.nickname}` : '';

  useEffect(() => {
    let ready = false;
    let started = false;
    let skip = false;
    let timer: number | undefined;
    const D = CURTAIN_MS[introTier];

    const start = () => {
      if (started) return;
      started = true;
      const curtain = curtainRef.current;
      if (!curtain) return onDone();
      // 转场一开始就放行点击：页面就绪即可操作，光幕只是视觉上的收尾
      if (rootRef.current) rootRef.current.style.pointerEvents = 'none';
      const glow = curtain.querySelector<HTMLElement>('.brand-glow');
      const delay = CURTAIN_LEAD[introTier];

      // 1) 光从徽标倾泻：光晕放大散开
      glow?.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(2.6)', opacity: 0 }], {
        duration: D * 0.7,
        easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
        fill: 'forwards',
      });
      // 品牌随光消散（淡出并微微上浮），给即将起飞的问候语让出干净的天空，避免文字叠着文字飞过
      curtain.querySelector<HTMLElement>('.brand-anchor')?.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translate3d(0, -16px, 0) scale(0.97)' },
        ],
        { duration: BRAND_DISSOLVE_MS, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' },
      );
      // 2) 幕布抬起，下沿光带随之扫过页面
      edgeRef.current?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1 }], { duration: D + delay, fill: 'forwards' });
      // 曲线中段放缓：旧的 (0.76, 0, 0.24, 1) 会在一瞬间冲过大半屏，肉眼来不及看清
      const lift = curtain.animate([{ transform: 'translate3d(0, 0, 0)' }, { transform: 'translate3d(0, -100%, 0)' }], {
        duration: D,
        delay,
        easing: 'cubic-bezier(0.62, 0.04, 0.3, 1)',
        fill: 'forwards',
      });
      // 页面自己的入场动画在光带扫过时开始播放
      window.setTimeout(releaseIntroHold, delay + D * 0.3);

      // 3) 问候语带头起飞：与光同时出发、比幕布先到（起步快、落地柔），飞落到首页标题处与之重合，稍停后淡出；
      //    文字不一致（非首页 / 其他页面）时随光上浮淡出。幕布晚 delay 才抬起，问候语不会被留在原处
      //    WebKit（iOS）上，CSS 入场动画结束后再对同一元素启动脚本动画，会在原位留下未重绘的残影。
      //    因此起飞时用一个从一开始就独立成层的克隆体去飞，原元素同一帧设为 visibility: hidden，强制原位置重绘
      const g = greetRef.current;
      const target = document.querySelector<HTMLElement>('[data-greet-target]');
      const FLY = D * 0.85;
      let greetDone: Promise<unknown> = Promise.resolve();
      const flyer = g && rootRef.current ? makeFlyer(g, rootRef.current) : null;
      if (g) g.style.visibility = 'hidden';
      if (flyer && target && target.textContent?.trim() === flyer.textContent?.trim()) {
        const fr = flyer.getBoundingClientRect();
        // 落点：横向取文字实际占据的范围（标题可能是撑满整行的块元素，如带 truncate 时），
        // 纵向取标题的行框（与问候语同为 24px × 1.25 行高，字形上下边界则因字体而异）
        const range = document.createRange();
        range.selectNodeContents(target);
        const text = range.getBoundingClientRect();
        const box = target.getBoundingClientRect();
        const s = text.width / parseFloat(flyer.style.width);
        const tx = text.left + text.width / 2 - (fr.left + fr.width / 2);
        const ty = box.top + box.height / 2 - (fr.top + fr.height / 2);
        flyer.animate([{ transform: 'scale(0.72)' }, { transform: `translate3d(${tx}px, ${ty}px, 0) scale(${s})` }], {
          duration: FLY,
          delay: GREET_TAKEOFF_DELAY,
          easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)',
          fill: 'forwards',
        });
        greetDone = flyer.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 280,
          delay: GREET_TAKEOFF_DELAY + FLY + 220,
          fill: 'forwards',
        }).finished;
      } else if (flyer) {
        greetDone = flyer.animate([{ transform: 'scale(0.72)', opacity: 1 }, { transform: 'translate3d(0, -48px, 0) scale(0.72)', opacity: 0 }], {
          duration: D * 0.6,
          delay: GREET_TAKEOFF_DELAY,
          easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)',
          fill: 'forwards',
        }).finished;
      }

      const finish = () => {
        markIntroSeen();
        releaseIntroHold();
        onDone();
      };
      // 幕布抬完且问候语淡出后卸载
      Promise.all([lift.finished, greetDone]).then(finish, finish);
    };

    const tryStart = () => {
      if (started || !ready) return;
      window.clearTimeout(timer);
      const wait = skip ? 0 : Math.max(0, INTRO_MIN[introTier] - sinceBoot());
      timer = window.setTimeout(start, wait);
    };
    const off = onPageReady(() => {
      ready = true;
      tryStart();
    });
    // 兜底：页面迟迟未就绪（弱网 / 异常）也不让开场挡住界面
    const failsafe = window.setTimeout(() => {
      ready = true;
      tryStart();
    }, 6000);
    skipRef.current = () => {
      skip = true;
      tryStart();
    };
    return () => {
      off();
      window.clearTimeout(timer);
      window.clearTimeout(failsafe);
    };
  }, [onDone]);

  return (
    <div ref={rootRef} className="intro" aria-hidden="true" style={{ ['--ag-t' as string]: phase }} onPointerDown={() => skipRef.current()}>
      <div ref={curtainRef} className="intro-curtain">
        <div className="bg-scene" />
        <div className="boot">
          <BrandAnchor />
        </div>
        <span ref={edgeRef} className="intro-edge" />
      </div>
      {/* 问候语独立成层（不随幕布移动），以隐藏的品牌块占位保证与静态壳同位 */}
      <div className="intro-greet-layer">
        <div className="boot">
          <div className="invisible">
            <BrandAnchor />
          </div>
          {text && (
            <p ref={greetRef} className="brand-greet on">
              {text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
