# 逆袭系统 · LifeOS 2.0（One-Box 全托管版）

极简短剧系统流个人自律应用：用户无需自己做菜单路由、填表单或手动打分定价——**只管随口说一句人话（或语音听写）**，意图裁决、动态加减分、奖赏估价、长期记忆沉淀与超时抓包全部交由 AI 智脑与本地算法包办。

## 快速运行

```bash
pnpm install
pnpm dev
```

## 免费大模型接入推荐

前往底部 **【📜 档案与资产 -> 设置】** 可一键选择：
1. **智谱 BigModel（国内免梯免费）**：`https://open.bigmodel.cn/api/paas/v4` · 模型 `glm-4.7-flash`
2. **Google Gemini（需梯子免费）**：`https://generativelanguage.googleapis.com/v1beta/openai` · 模型 `gemini-2.5-flash`

未配置 API Key 时，内置的本地规则引擎（`src/utils/offlineRouter.ts` + `src/utils/timeContext.ts`）仍可完整处理 One-Box 全部意图与时间感知派单。

## 核心配置与架构目录

- 可调平衡参数（经验梯度、15% 暴击率、超时抓包分钟阈值）：`src/config/systemConfig.ts`
- AI 裁决中枢与时间感知派单：`src/utils/aiDirector.ts`、`src/utils/timeContext.ts`
- 离线智能意图路由：`src/utils/offlineRouter.ts`
- 全托管状态机：`src/hooks/useLifeOS.ts`
