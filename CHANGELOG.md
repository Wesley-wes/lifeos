# Changelog

## v2.1.0 - 2026-11-28
- 新增 GitHub Actions 自动构建与 GitHub Pages 静态部署流水线（`.github/workflows/deploy.yml`）。
- Vite 构建启用 `base: './'` 相对路径，适配子路径部署。
- 新增完整 PWA 支持：`manifest.webmanifest`、HUD 风格 SVG/PNG 图标（`192x192`、`512x512`、`apple-touch-icon.png`）与轻量级 Network-First Service Worker（`sw.js`），支持手机浏览器“添加到主屏幕”全屏启动。

## v2.0.0 - 2026-11-27
- 重构为 One-Box 全托管架构：底栏精简为【系统主控】与【档案与资产】，首页提供万能一句话指令框与 Web Speech 原生语音输入，由 LLM 智脑或离线智能规则自动完成意图裁决、动态加减分、兑换估价、急救派单与长期记忆沉淀。
- 新增时间感知焦点行动卡与 `🚨 超时抓包审讯` 机制，并内置智谱 BigModel 免费 `glm-4.7-flash` 及 Google Gemini 免费 `gemini-2.5-flash` 预设。

## v1.0.0 - 2026-11-26
- 发布《逆袭系统 · LifeOS》初版：短剧系统 HUD 界面、五维属性面板、Web Audio 原生合成音效、15% 命运暴击翻倍、`localStorage` 持久化与 JSON 导入导出。
