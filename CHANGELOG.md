# Changelog

## v3.0.0 - 2026-11-29
- **极简《女神异闻录》视觉重构（全站风格统一去“AI 味”）**：统一收口至纯暗炭黑 `#09090B` + 亚光面板 `#121317` + 绯红 `#E60012` + 亮金 `#FACC15` 与 `1px` 极细分割层级，清除毛玻璃、发光描边与嵌套框套框，同步升级 Persona 几何切角 PWA 图标与 `sw.js` 缓存策略。
- **多步个性化建档与“爽剧”剧情自洽体系**：新增 `src/config/narrativeConfig.ts` 与多步觉醒绑定弹窗（`BindingModal.tsx`），打通角色出身背景、主/副属性倾向、开篇爽剧序章以及离线/在线系统口吻与任务馈赠自洽。
- **剧情化完整新手引导教学**：新增 `src/config/tutorialConfig.ts` 与主控台单行引导条（`TutorialQuestBanner.tsx`），将核心操作闭环融入初见主线，支持进度持久化与完成后自然转入自由模式。
- **交互与边界加固**：首页五维属性条升级为纯中文两字（学识/颜值/体魄/财富/意志）+ 统一 `2px` 阶位进度细线，并完成防连击锁、存档导出 Blob 竞态修复及离线路由边界加固。

## v2.1.0 - 2026-11-28
- 新增 GitHub Actions 自动构建与 GitHub Pages 静态部署流水线（`.github/workflows/deploy.yml`）。
- Vite 构建启用 `base: './'` 相对路径，适配子路径部署。
- 新增完整 PWA 支持：`manifest.webmanifest`、HUD 风格 SVG/PNG 图标（`192x192`、`512x512`、`apple-touch-icon.png`）与轻量级 Network-First Service Worker（`sw.js`），支持手机浏览器“添加到主屏幕”全屏启动。

## v2.0.0 - 2026-11-27
- 重构为 One-Box 全托管架构：底栏精简为【系统主控】与【档案与资产】，首页提供万能一句话指令框与 Web Speech 原生语音输入，由 LLM 智脑或离线智能规则自动完成意图裁决、动态加减分、兑换估价、急救派单与长期记忆沉淀。
- 新增时间感知焦点行动卡与 `🚨 超时抓包审讯` 机制，并内置智谱 BigModel 免费 `glm-4.7-flash` 及 Google Gemini 免费 `gemini-2.5-flash` 预设。

## v1.0.0 - 2026-11-26
- 发布《逆袭系统 · LifeOS》初版：短剧系统 HUD 界面、五维属性面板、Web Audio 原生合成音效、15% 命运暴击翻倍、`localStorage` 持久化与 JSON 导入导出。
