# 拾光记账 · z-bookkeeping

一款**零服务器成本**的家庭共享记账 PWA：液态玻璃（Liquid Glass）流光界面，家人各自记账、彼此可见，全部运行在 Cloudflare 免费套餐上。

- **前端**：React 19 + Vite + Tailwind CSS 4 + Motion 动效 + Recharts 图表，PWA 可"添加到主屏幕"
- **后端**：Cloudflare Pages Functions + Hono
- **数据库**：Cloudflare D1（SQLite）
- **认证**：自建账号密码（PBKDF2 哈希）+ 服务端会话（会话 id 签进 JWT，存于 HttpOnly Cookie，可随时作废）

## 功能

| 模块 | 说明 |
|---|---|
| 记一笔 | 底部弹出面板、分类图标网格、计算器键盘（支持 `+` `−`）、日期/备注、桌面端键盘输入 |
| 明细 | 月度汇总卡（支出/收入/结余/日均）、预算进度条、按日分组列表、按成员筛选 |
| 统计 | 分类环形图 + 排行、每日柱状图、成员对比、近 6 个月趋势 |
| 家庭 | 预算环、成员本月支出、邀请码 / 邀请链接（7 天有效）、加入申请审批、移出成员 |
| 我的 | 资料与头像颜色、深色模式、分类管理（支持一键补全预设）、导出 CSV、修改密码、退出家庭 |
| 离线记账 | 本地缓存会话/分类/近期账单与统计；断网记账先存入本地队列并标记「待同步」，联网后自动幂等上传（防重复入账） |

权限：同一家庭的成员**可以查看**所有账目，但**只能修改/删除自己记的账**。

成员管理：
- 用邀请码注册后先停在「等待确认」页，看不到任何家庭数据，户主在家庭页同意后才加入；拒绝或撤回会删除这个账号，7 天没处理自动作废。同一家庭最多同时有 5 个待确认申请。
- 邀请码生成或重置后 7 天有效，过期后户主可一键重新生成。
- 户主可以移出成员，成员也可以自己退出（户主不能被移出、也不能退出）。账跟人走：离开的人记过的账和清风日打卡会转到 TA 自己的新账本，家里的分类一起复制过去；原家庭的统计从此不含这些账。

## 目录结构

```
functions/api/[[route]].ts   Pages Functions 入口（转发给 Hono）
server/                      后端：路由、密码哈希、默认分类
migrations/                  D1 数据库表结构
src/                         前端 React 应用
scripts/gen-icons.mjs        生成 PWA 图标
wrangler.toml                Cloudflare 配置（D1 绑定）
```

## 本地开发

```bash
pnpm install
cp .dev.vars.example .dev.vars      # 修改其中的 JWT_SECRET
pnpm db:migrate:local                # 初始化本地 D1
pnpm dev                             # 打开 http://localhost:5173
```

`pnpm dev` 会同时启动 Vite（5173 端口）和 `wrangler pages dev`（8788 端口，提供 API 和本地 D1），Vite 会把 `/api` 请求代理到 8788。

## 部署到 Cloudflare（一次性操作）

```bash
# 1. 登录 Cloudflare
pnpm exec wrangler login

# 2. 创建 D1 数据库，把输出的 database_id 填进 wrangler.toml
pnpm exec wrangler d1 create z-bookkeeping

# 3. 在线上数据库建表
pnpm db:migrate:remote

# 4. 创建 Pages 项目
pnpm exec wrangler pages project create z-bookkeeping --production-branch main

# 5. 设置 JWT 密钥（输入一串随机字符，例如 `openssl rand -base64 32` 的输出）
pnpm exec wrangler pages secret put JWT_SECRET --project-name z-bookkeeping

# 6. 构建并发布
pnpm deploy
```

之后每次更新代码，只需再执行 `pnpm deploy`。如果修改了表结构，先新增 `migrations/000X_xxx.sql`，再执行 `pnpm db:migrate:remote`。

> 也可以改用 Git 自动部署：Cloudflare 控制台 → Workers & Pages → 创建 → Pages → 连接 GitHub 仓库，构建命令填 `pnpm build`，输出目录填 `dist`。D1 绑定会从 `wrangler.toml` 中读取，`JWT_SECRET` 需要在项目 Settings → Variables and Secrets 里添加。

## 绑定自定义子域名（与 Vercel 博客共存）

根域名（如 `example.com`）继续指向 Vercel 博客，**记账用一个子域名**，比如 `money.example.com`：

1. Cloudflare 控制台 → Workers & Pages → `z-bookkeeping` → **Custom domains** → **Set up a custom domain**
2. 输入 `money.example.com` → 确认。因为域名本身就托管在 Cloudflare，系统会**自动添加 CNAME 记录**，几分钟后 SSL 证书生效
3. 原有指向 Vercel 的 `@` / `www` 记录不受影响

> 如果你的 DNS 里有指向 Vercel 的通配符记录（`*`），也不影响：精确的子域名记录优先于通配符记录。

## 安装到手机

用手机浏览器打开 `https://money.example.com`：
- **iOS Safari**：分享 → 添加到主屏幕
- **Android Chrome**：菜单 → 安装应用 / 添加到主屏幕

## 免费额度参考

| 服务 | 免费额度 | 家庭使用量级 |
|---|---|---|
| Pages 静态资源 | 不限请求 | — |
| Functions（Workers） | 10 万次请求/天 | 每天几百次 |
| D1 | 5 GB 存储，读 500 万行/天、写 10 万行/天 | 十年也用不完 |

## 安全加固配置（生产环境推荐）

在 Cloudflare Pages 项目 → **Settings → Variables and Secrets** 中可配置以下变量：

| 变量名 | 类型 | 作用 |
|---|---|---|
| `JWT_SECRET` | Secret（必填） | 256 位随机密钥，用于签发和校验登录 Cookie |
| `CREATE_FAMILY_PASSCODE` | Secret（推荐） | 建家口令，配置后仅凭口令可创建新家庭（家人通过邀请码加入不受影响） |
| `ALLOWED_HOST` | Secret（推荐） | 允许访问 API 的域名白名单（如 `bookkeeping.beaclnd.tech`，多个用逗号分隔），防止绕过自定义域名直接访问 `*.pages.dev` 和各次部署的哈希网址 |

> 仓库里有 `wrangler.toml` 时，每次部署都会按它重写项目的普通环境变量（Plain text），在控制台单独添加的普通变量会被清掉，所以上面三个都要设成 **Secret**。改完变量要从 main 重新触发一次构建才生效；控制台里的「重试部署」沿用旧部署当时的变量，不会带上新值。

此外，代码里已内置以下防护：

- **登录会话可作废**：每次登录在 `sessions` 表记一行，闲置 30 天过期，使用中每天顺延一次。退出登录立即作废本设备的会话；修改密码会让该账号的其他设备全部下线。
- **限流**：基于 D1 的全局限流，按 IP 计：登录 10 次/5 分钟、注册 5 次/10 分钟；按账号计：改密 5 次/10 分钟、批量导入 100 批/小时，同一用户名 15 分钟内输错 10 次暂停登录（换 IP 也无效）。
- **密码规则**：8–64 位，拦截常见弱密码、整串连续或重复的字符，以及与用户名相同的密码。
- **请求校验**：写操作只接受同源请求（`Sec-Fetch-Site` / `Origin`），请求体上限 32KB（批量导入 1MB），家庭名称和预算只有创建者能改。
- **导出 CSV**：以 `= + - @` 开头的单元格前加单引号，防止在 Excel 中被当作公式执行。
- **安全响应头**：CSP（内联脚本按哈希放行，构建时由 `vite.config.ts` 的 `cspHashes` 插件写入 `dist/_headers`；外部脚本只放行 Cloudflare Web Analytics 自动注入的统计脚本）、HSTS、`X-Frame-Options` 等。

> Cloudflare 免费版还可以在控制台加一条边缘限速规则（Security → WAF → Rate limiting rules），在请求到达应用前拦住刷登录接口的流量。

> 升级到含 `0010_sessions.sql` 的版本时，要**先**执行 `pnpm db:migrate:remote` 再部署，否则所有接口都会因缺表报错。升级前签发的旧登录 Cookie 会在首次访问时自动换成新会话，不需要重新登录。这条兼容通道只接受会话版上线（2026-12-09）之前签发的旧 Cookie，2027-01-08 之后自动关闭（`server/security.ts` 的 `LEGACY_ISSUED_BEFORE`）。
>
> `0011_member_management.sql` 同理要先迁移再部署。已有成员都记为正式成员，已有的邀请码从迁移当天起算 7 天有效。

## 后续可以扩展的方向

- 多账户（现金/微信/支付宝/信用卡）与转账
- 周期账单（房租、订阅自动入账）
- 小票拍照（Cloudflare R2，免费 10 GB）
