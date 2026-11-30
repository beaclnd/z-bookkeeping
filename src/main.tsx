import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { LazyMotion, MotionConfig } from 'motion/react';
import { StoreProvider } from './store';
import App from './App';
import './styles.css';

const loadMotionFeatures = () => import('./lib/motionFeatures').then((m) => m.default);

if ('serviceWorker' in navigator) {
  let hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
}

// 生产构建中主样式表由首帧后的加载器注入（见 vite.config.ts renderFirst）：等它就绪再渲染，杜绝无样式内容闪烁；
// 静态品牌启动壳在此期间保持可见。开发模式下没有该标签，直接渲染。
function mainCssReady() {
  const links = [...document.querySelectorAll<HTMLLinkElement>('link[data-main-css]')].filter((l) => !l.hasAttribute('data-loaded'));
  return Promise.all(
    links.map(
      (l) =>
        new Promise<void>((resolve) => {
          l.addEventListener('load', () => resolve(), { once: true });
          l.addEventListener('error', () => resolve(), { once: true });
        }),
    ),
  );
}

void mainCssReady().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <LazyMotion features={loadMotionFeatures} strict>
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <StoreProvider>
              <App />
            </StoreProvider>
          </BrowserRouter>
        </MotionConfig>
      </LazyMotion>
    </StrictMode>,
  ),
);
