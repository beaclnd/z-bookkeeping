import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * 首屏优先加载策略：
 * 1. 把 src/critical.css 内联为 <style>：静态品牌启动壳不再等待任何外部样式即可首帧绘制（FCP/LCP）。
 * 2. 构建产物中移除阻塞的样式表 / 入口脚本 / modulepreload 标签，改由 body 末尾的内联加载器
 *    在浏览器上报首次内容绘制（FCP）后立即并行注入（不支持 Paint Timing 时 120ms 兜底）；
 *    src/main.tsx 会等主样式表加载完成再渲染 React。
 *    代价仅是应用资源晚 1–2 帧开始下载，换来首帧不被任何网络请求阻塞。
 */
function renderFirst(): Plugin {
  const css = () =>
    readFileSync(new URL('./src/critical.css', import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s*([{}:;,>])\s*/g, '$1')
      .replace(/\s+/g, ' ')
      .replace(/;}/g, '}')
      .trim();
  return {
    name: 'render-first',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        let out = html.replace('</title>', `</title>\n    <style>${css()}</style>`);
        if (!ctx.bundle) return out; // 开发模式由 Vite 自行注入脚本与样式

        const entry = out.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/)?.[1];
        const styles = [...out.matchAll(/<link rel="stylesheet" crossorigin href="([^"]+)">/g)].map((m) => m[1]);
        const preloads = [...out.matchAll(/<link rel="modulepreload" crossorigin href="([^"]+)">/g)].map((m) => m[1]);
        if (!entry) return out;
        out = out
          .replace(/\s*<script type="module" crossorigin src="[^"]+"><\/script>/, '')
          .replace(/\s*<link rel="stylesheet" crossorigin href="[^"]+">/g, '')
          .replace(/\s*<link rel="modulepreload" crossorigin href="[^"]+">/g, '');
        const loader = `<script>(function(){var d=document,h=d.head;function a(t,p){var e=d.createElement(t);for(var k in p)e[k]=p[k];e.crossOrigin='';h.appendChild(e);return e}function go(){${JSON.stringify(styles)}.forEach(function(u){var l=a('link',{rel:'stylesheet',href:u});l.setAttribute('data-main-css','');l.onload=l.onerror=function(){l.setAttribute('data-loaded','')}});${JSON.stringify(preloads)}.forEach(function(u){a('link',{rel:'modulepreload',href:u})});a('script',{type:'module',src:${JSON.stringify(entry)}})}var done=0;function once(){if(!done){done=1;go()}}try{new PerformanceObserver(function(l,o){if(l.getEntriesByName('first-contentful-paint').length){o.disconnect();once()}}).observe({type:'paint',buffered:true})}catch(e){}setTimeout(once,120)})()</script>`;
        return out.replace('</body>', `    ${loader}\n  </body>`);
      },
    },
  };
}

/**
 * 内容安全策略（CSP）：public/_headers 里的占位符在构建结束后替换为 dist/index.html 中各段内联脚本 / 样式的 sha256，
 * 只放行这几段内联代码和同源资源。万一某个依赖被投毒，也无法加载外部脚本或把数据发往其他域名。
 */
function cspHashes(): Plugin {
  let outDir = 'dist';
  const hash = (code: string) => `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`;
  return {
    name: 'csp-hashes',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const html = readFileSync(`${outDir}/index.html`, 'utf8');
      const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => hash(m[1]));
      const styles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => hash(m[1]));
      const file = `${outDir}/_headers`;
      const headers = readFileSync(file, 'utf8');
      if (!headers.includes('{{CSP_SCRIPT_HASHES}}')) throw new Error('public/_headers 缺少 CSP 占位符');
      writeFileSync(
        file,
        headers.replace('{{CSP_SCRIPT_HASHES}}', scripts.join(' ')).replace('{{CSP_STYLE_HASHES}}', styles.join(' ')),
      );
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    renderFirst(),
    cspHashes(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      // 清单图标与 iOS 主屏图标交给系统在安装时获取，不进入 Service Worker 预缓存
      includeManifestIcons: false,
      manifest: {
        name: '拾光记账',
        short_name: '拾光记账',
        description: '简洁优雅的家庭共享记账应用',
        lang: 'zh-CN',
        theme_color: '#5a35d8',
        background_color: '#0c0b1d',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // /.well-known/assetlinks.json 是安卓 TWA 的域名验证文件，不能被单页应用兜底路由接管
        navigateFallbackDenylist: [/^\/api/, /^\/\.well-known\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // 应用图标只在安装 / 添加到主屏幕时由系统获取，无需随 Service Worker 预缓存（高保真渐变 PNG 约 0.5MB）
        globIgnores: ['**/icon-*.png', '**/apple-touch-icon.png'],
      },
    }),
  ],
  server: {
    proxy: { '/api': 'http://127.0.0.1:8788' },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/') ||
            id.includes('/node_modules/react-router')
          ) {
            return 'react';
          }
        },
      },
    },
  },
});
