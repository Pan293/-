# NOTICE · 授权与署名

本项目现用名 **「轻学英语 / QingXue English」**，是 **[WirelessLaserRay/Reciter](https://github.com/WirelessLaserRay/Reciter)** 的二次开发版本（Fork）。

## 原始作品

- 项目：Reciter — 现代化、本地优先的英语学习与间隔重复记忆客户端
- 作者：**WirelessLaserRay**
- 源码：<https://github.com/WirelessLaserRay/Reciter>
- 许可证：MIT License（见仓库根目录 `LICENSE`）

原始作品的版权声明与许可证文本已完整保留。根据 MIT 协议，任何复制、修改、分发都必须保留上述版权声明与许可声明。

## 本仓库的修改

在原项目之上做了以下增改（详见 `CHANGELOG-FORK.md`）：

1. 记忆点体系（积分账本、等级、排行榜）
2. 视频广场（外网英语学习视频分享，与 Cloudflare Worker 社区接口）
3. 全局 AI 学习助手（悬浮弹窗、流式问答）
4. 学习卡正面直读释义（设置项 `show_meaning_on_front`）
5. 构建链路调整（`vite.config.ts` 使用 terser 压缩）

## 使用建议

- 如果你只是想用这个软件：直接使用上游原版即可，不必用本仓库。
- 如果你想二次开发：欢迎 Fork，但请同样保留 `LICENSE` 与本 `NOTICE.md`。
- 本项目按「现状」提供，不附带任何担保；其中的外媒内容抓取、第三方 TTS 接口等实现仅供学习交流，公开分发前请自行评估合规风险。

## 第三方资源

| 资源 | 来源 | 许可 |
|---|---|---|
| FSRS 算法 | [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | MIT |
| 词库数据 | [Qwerty Learner](https://github.com/RealKai42/qwerty-learner) / [ECDICT](https://github.com/skywind3000/ECDICT) | MIT / MIT |
| UI 组件 | [shadcn/ui](https://github.com/shadcn-ui/ui)、[Tailwind CSS](https://tailwindcss.com) | MIT |
