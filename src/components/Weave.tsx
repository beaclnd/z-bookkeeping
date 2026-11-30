import { BrandAnchor } from './Brand';
import { bootPhase } from '../lib/boot';

const STAR_PATH = 'M256 112 C261 156 266 166 308 172 C266 178 261 188 256 232 C251 188 246 178 204 172 C246 166 251 156 256 112Z';

/** 掬光卡的玻璃本体：极光 + 呼吸的小星（静态壳、等待态与显影幕共用同一结构，样式在 critical.css） */
export function GlassCard() {
  return (
    <div className="ag-card">
      <span className="ag-aurora">
        <i />
        <i />
        <i />
      </span>
      <span className="ag-star">
        <svg viewBox="200 108 112 128">
          <path d={STAR_PATH} fill="currentColor" />
        </svg>
      </span>
    </div>
  );
}

/** 等待态：「掬光」—— 光滴落下、轮廓流光、玻璃注满（与 index.html 静态壳同构） */
export function WeaveFrame({ onSkip }: { onSkip: () => void }) {
  return (
    <div className="ag-frame is-live" aria-hidden="true" onPointerDown={onSkip}>
      <span className="ag-drop" />
      <GlassCard />
      <span className="ag-splash" />
      <span className="ag-orbit">
        <i />
        <i className="ccw" />
      </span>
    </div>
  );
}

/**
 * 晨光显影幕：覆盖在真实表单上的玻璃卡，一道晨光自上而下扫过——
 * 外框下移、内容等距反向移动（纯合成器），光线扫过之处露出真实控件，控件随之逐行凝结
 */
export function DawnVeil({ onGone }: { onGone: () => void }) {
  return (
    <div className="ag-veil" aria-hidden="true">
      <div
        className="ag-veil-move"
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) onGone();
        }}
      >
        <div className="ag-veil-inner">
          <GlassCard />
        </div>
      </div>
      <span className="ag-dawn" />
    </div>
  );
}

/**
 * 未登录冷启动从受保护路由重定向到 /login 的那一帧：渲染与静态壳 / 登录页同构的品牌与掬光卡，
 * 避免 <Navigate> 空渲染造成一帧空白
 */
export function BootStage() {
  return (
    <main className="boot pb-safe" style={{ ['--ag-t' as string]: bootPhase() }}>
      <BrandAnchor />
      <WeaveFrame onSkip={() => {}} />
    </main>
  );
}
