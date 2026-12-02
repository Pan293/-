# 轻学英语 本地部署说明

部署时间：2026-11-29
版本：v0.16.9（main 分支 d09dd96）
位置：`C:\Users\pan\Documents\Reciter`

## 目录结构

```
C:\Users\pan\Documents\Reciter\       源码（git 仓库，可直接 git pull / 改代码）
C:\Users\pan\Documents\Reciter-env\   自带的 Node 运行时 + npm（不改动系统 PATH）
C:\Users\pan\Documents\Reciter\node_modules\   已安装依赖（922 个包，约 263MB）
C:\Users\pan\Documents\Reciter\dist\  已构建的网页产物
```

## 启动网页版

双击 `start-reciter.bat`（或桌面上的 Reciter 快捷方式）：

- 会在本机启动开发服务器，并自动打开 <http://127.0.0.1:14210/>
- 关闭那个黑色命令行窗口即停止服务
- 端口 14210 是项目固定的，避开 Windows 保留端口段

命令行方式：

```bat
cd /d C:\Users\pan\Documents\Reciter
set PATH=C:\Users\pan\Documents\Reciter-env;%PATH%
node ..\Reciter-env\npm\bin\npm-cli.js run dev
```

## 常用命令

| 目的 | 命令 |
|---|---|
| 启动开发服务器 | `start-reciter.bat` |
| 构建生产包到 dist/ | `build-web.bat` |
| 重装依赖 | `node ..\Reciter-env\npm\bin\npm-cli.js ci --registry=https://registry.npmmirror.com` |
| 跑测试 | `node ..\Reciter-env\npm\bin\npm-cli.js test` |
| 类型检查 | `node ..\Reciter-env\npm\bin\npm-cli.js exec tsc --noEmit` |

## 验证结果

- 依赖安装：成功（npm ci，922 包）
- 生产构建：`tsc && vite build` 成功，产物 `dist/`，主包 1.70MB（gzip 520KB）
- 单元测试：**14 个文件 / 94 个用例全部通过**
- 开发服务器：`http://127.0.0.1:14210/` 返回 200

## 数据存在哪

- 网页版（当前部署形态）：浏览器 IndexedDB（库名 `reciter-sqljs-db`），换浏览器或清缓存会丢失，请定期在「设置 → 数据」导出备份。
- 桌面版：`%APPDATA%\com.reciter.app\reciter.db`（SQLite）。

## 桌面版（Tauri）说明

源码里的 `src-tauri/` 是 Tauri 2 桌面壳。当前**未安装 Rust 工具链**，所以只能跑网页版。

本机已有 Visual Studio 的 MSVC C++ 工具（Tauri 编译需要），缺的只有 Rust：

```powershell
# 需要联网，约 1.5GB 下载 + 首次编译 5~15 分钟
winget install Rustlang.Rustup
# 然后
cd C:\Users\pan\Documents\Reciter
node ..\Reciter-env\npm\bin\npm-cli.js run tauri build
```

产物在 `src-tauri\target\release\bundle\`。

## 已知问题

1. 开发服务器会监听项目目录做热更新；不要再把可执行文件放进项目目录（会触发 `EBUSY` 崩溃，这也是 Node 运行时被放到 `..\Reciter-env` 的原因）。
2. 主 bundle 1.7MB 偏大（recharts / sql.js 都打进了主包），后续可做 `manualChunks` 拆分。
3. `npm run dev` 是开发模式，首次打开页面会现场编译模块，比生产包慢；日常用建议先 `build-web.bat` 再预览，或做桌面版。

## 之后怎么改代码

源码已在本地 git 仓库中：

```bat
cd /d C:\Users\pan\Documents\Reciter
git checkout -b my-changes
```

改完 `git diff` 即可。注意 `dist/`、`node_modules/` 已被 .gitignore 忽略。

---

## 记忆点 / 视频广场（2026-11-29 新增）

### 记忆点是什么

一个轻量的激励体系，数据全部落在本地 SQLite（Web 端为 IndexedDB），不依赖云服务：

| 行为 | 奖励 | 限制 |
|---|---|---|
| 第一次真正记住一个单词 | +1 | 每张卡片终身只计一次；「忘记」不计 |
| 分享一条外网英语学习视频 | +100 | 同一链接只计一次；每人每天最多 10 条 |

- 账本表：`point_events`（只追加，`UNIQUE(kind, ref_key)` 保证幂等）
- 视频表：`video_shares`（本地优先，`synced=0` 表示还没推到社区）
- 等级：0 / 100 / 300 / 700 / 1500 / 3000 / 6000 / 12000 分，共 8 级称号
- 侧栏新增两个入口：**视频广场**（/videos）、**记忆点**（/leaderboard）

### 排行榜怎么才能真正多人

排行榜走 Cloudflare Worker 的 `/api/community/*` 接口（无需登录，随机 userId + 昵称）：

```bat
cd C:\Users\pan\Documents\Reciter\worker
npm install
npx wrangler deploy            :: 需要先 npx wrangler login
```

部署完把 Worker 地址填到「记忆点 → 我的身份 → 社区服务地址」即可（与同步服务可以共用一个域名）。
不填也能用，只是排行榜里只有你自己。

### 已知取舍

- 积分由客户端账本计算，服务端只做「防爆分」限幅（单次最多 +2000），适合小圈子共学，不适合严肃竞赛。
- Worker 用 KV 存榜单与视频（读改写），高并发下可能丢少量更新；要更严谨可迁移到 D1。
- 视频只存链接与标题，不下载、不转存，点「打开」走系统浏览器。

### 学习卡正面直读释义（2026-11-29）

- 新增组件 `src/components/study/card/DirectReviewView.tsx`：正面同时给出发音按钮、音标、中文释义、例句与同族词，底部直接是评分按钮，不再需要「翻面 / 点开」。
- 开关：**设置 → 学习流与交互体验 → 卡片正面显示释义**（`show_meaning_on_front`，默认开启）。
- 生效范围：主动回忆（桌面端）、经典翻转。关闭开关即恢复原有「先回忆、再翻面」流程。
- 不受影响：新卡教学（本来就显示释义）、快速测试、AI 靶向攻克（测试类模式不能提前泄题）、移动端「看中文拼英文」拼写训练。

### 全局 AI 学习助手（2026-11-30）

- 右下角悬浮球（`Ctrl+J` 开关），任意页面可用；小弹窗样式，流式逐字输出，可随时停止/清空。
- 正在学习时自动带上当前单词作为上下文；提问不限于单词（语法、长难句、写作、复习规划都行）。
- 未配置模型时，点悬浮球会引导打开配置向导（DeepSeek / Ollama / 自定义 OpenAI 兼容）。
- 相关文件：`src/components/ai/AIAssistant.tsx`、`src/lib/ai-assistant.ts`；`src/lib/ai-client.ts` 的 `chat/streamChat` 新增了 `AbortSignal` 支持。
- 网页版受浏览器 CORS 限制，云端厂商若不放行需自建代理；桌面版（Tauri）走原生 HTTP，无此问题。

> 构建说明：本机 esbuild 压缩阶段会因临时文件被锁而报 `Access is denied`，
> 因此 `vite.config.ts` 已改为 `target: esnext` + `minify: "terser"`（terser 已加入 devDependencies）。
