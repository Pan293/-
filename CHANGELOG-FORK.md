# 二次开发变更记录（Fork）

本文件只记录**相对上游 [WirelessLaserRay/Reciter](https://github.com/WirelessLaserRay/Reciter) 的增量改动**。
上游自身的版本历史见 `CHANGELOG.md`。

## 基于上游版本

- 上游 commit：`d09dd96`（v0.16.9，main 分支）

## 新增功能

### 0. 品牌重命名

- 项目更名为 **轻学英语 / QingXue English**（上游原名 Reciter）
- 显示层：侧栏品牌、页面标题、PWA 名称、关于页、窗口标题
- 标识层：npm 包名 `qingxue-english`、Rust crate `qingxue`、Tauri 标识 `com.qingxue.app`、Worker 名 `qingxue-english-worker`
- **刻意保留**：IndexedDB / localStorage / 数据库表 `_reciter_migrations` / SQLite 文件名 `reciter.db` 等存储标识，避免升级后老数据丢失

### 1. 记忆点体系（Memory Points）

- 新增数据表 `point_events`（只追加的积分账本）与 `video_shares`（视频分享记录），迁移 `011_memory_points.sql`
- 规则：第一次真正记住一个单词 +1（每张卡只计一次，「忘记」不计）；分享一条学习视频 +100（同一 URL 只计一次，每日上限 10 条）
- 8 级等级体系（0 / 100 / 300 / 700 / 1500 / 3000 / 6000 / 12000 分）
- 新增页面 `/leaderboard`：我的积分、等级进度、排行榜、昵称与社区地址配置、历史积分补发
- 积分在 `applyReview()` 内记账，学习 / 测验 / AI 测试三条链路统一生效

### 2. 视频广场（Video Square）

- 新增页面 `/videos`：粘贴外链分享学习视频，自动识别平台、清理跟踪参数、本地留档
- Cloudflare Worker 新增 `/api/community/*` 接口：排行榜、成绩上报、视频列表、视频分享、点赞
- 未配置社区服务时自动降级为纯本地模式

### 3. AI 学习助手

- 全局悬浮球 + 小弹窗（`Ctrl+J` 开关），任意页面可用
- 流式输出、可中断、可清空；学习时自动带入当前单词上下文
- `AIClient.chat / streamChat` 新增 `AbortSignal` 支持
- 未配置模型时引导至原有配置向导

### 4. 学习卡正面直读释义

- 新增 `DirectReviewView`：正面同时展示单词、音标、发音、释义、例句
- 受设置项 `show_meaning_on_front` 控制（默认开启）；关闭后恢复原有「先回忆、再翻面」
- 不影响新卡教学、快速测试与 AI 靶向攻克

## 工程改动

- `vite.config.ts`：构建目标改为 `esnext`、压缩改用 `terser`（规避 Windows 下 esbuild 临时文件被占用导致的构建失败），`terser` 加入 devDependencies
- 新增 3 个测试文件（记忆点、AI 助手提示词、正面释义开关），测试总数 112 个
- 新增 `DEPLOY.md`（本地部署说明，含个人环境路径，未纳入公开仓库）

## 未包含的改动

- 不含任何个人 API Key、账号令牌或本地数据库文件
- 不含 `release/` 构建产物与本地启动脚本
