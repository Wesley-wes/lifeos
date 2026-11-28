import { PERSONA_META, STAT_KEYS, getRealmInfo } from '../config/systemConfig';
import type {
  FocusMission,
  LLMConfig,
  LifeOSState,
  StatDelta,
  StatKey,
  SystemVerdict,
  VerdictIntent,
} from '../types/system';
import { callLLMJson } from './llm';
import { formatTimeHM } from './storage';
import { getCurrentTimeSlot } from './timeContext';

/** 钳制属性变动区间，防止模型给出夸张数值破坏游戏寿命 */
function clampStatDelta(
  raw: unknown,
  mode: 'positive' | 'negative' | 'optional',
  fallbackKey: StatKey = 'WIL',
): StatDelta | undefined {
  const result: StatDelta = {};
  if (raw && typeof raw === 'object') {
    for (const key of STAT_KEYS) {
      const val = Number((raw as Record<string, unknown>)[key]);
      if (Number.isFinite(val) && val !== 0) {
        if (mode === 'negative') {
          result[key] = -Math.min(10, Math.max(2, Math.round(Math.abs(val))));
        } else {
          result[key] = Math.min(12, Math.max(2, Math.round(Math.abs(val))));
        }
      }
    }
  }

  if (Object.keys(result).length === 0) {
    if (mode === 'optional') return undefined;
    result[fallbackKey] = mode === 'negative' ? -5 : 6;
  }
  return result;
}

function normalizeAssignedMission(
  raw: unknown,
  defaultTimeTag: string,
): Omit<FocusMission, 'id'> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.title !== 'string' || !obj.title.trim()) return null;

  return {
    title: obj.title.trim().slice(0, 28),
    dramaPrompt:
      typeof obj.dramaPrompt === 'string' && obj.dramaPrompt.trim()
        ? obj.dramaPrompt.trim().slice(0, 140)
        : `立刻执行【${obj.title.trim()}】，用行动击穿惰性！`,
    durationMinutes: Math.min(
      60,
      Math.max(3, Math.round(Number(obj.durationMinutes) || 10)),
    ),
    rewards: clampStatDelta(obj.rewards, 'positive', 'WIL')!,
    coins: Math.min(40, Math.max(5, Math.round(Number(obj.coins) || 15))),
    timeTag:
      typeof obj.timeTag === 'string' && obj.timeTag.trim()
        ? obj.timeTag.trim().slice(0, 14)
        : defaultTimeTag,
    isAiGenerated: true,
  };
}

/** 组装喂给 LLM 的宿主全景上下文（精确时间段 + 隐藏画像 + 长期记忆 + 五维面板 + 最近战报） */
export function buildHostContextPrompt(state: LifeOSState): string {
  const realm = getRealmInfo(state.totalExp);
  const persona = PERSONA_META[state.settings.persona];
  const timeCtx = getCurrentTimeSlot();
  const p = state.profile;

  const memoryLines =
    p.memories.length > 0
      ? p.memories.map((m, i) => `  ${i + 1}. ${m.content}`).join('\n')
      : '  （暂无记忆，请在宿主说话时暗中提炼有价值的行为规律与习惯）';

  const recentLogs =
    state.logs.length > 0
      ? state.logs
          .slice(0, 10)
          .map(
            (l) =>
              `  - [${l.dateKey} ${formatTimeHM(l.timestamp)}] (${l.type}) ${l.title}${l.isCrit ? ' [暴击]' : ''}`,
          )
          .join('\n')
      : '  （暂无近期战报）';

  return `你是《逆袭系统 · LifeOS》的全权裁决中枢（高维短剧系统）。
宿主无需自己分类、算分或填表——宿主只管随口说人话，由你做绝对权威的裁决、定价、加减分、记记忆与派任务！

【你的人格设定】：${persona.name} —— ${persona.promptInstruction}

【当前真实时间与战术策略】：
- 此时本地时间：${timeCtx.clockText}（${timeCtx.label}）
- 时段约束：${timeCtx.strategyHint}

【宿主核心档案（隐藏/实时演进）】：
- 代号：${state.nickname} | 境界：${realm.fullLabel}（总经验 ${state.totalExp}，当前可用金币 ${state.coins}）
- 五维点数：学识(INT)=${state.stats.INT}, 颜值(CHA)=${state.stats.CHA}, 体魄(STR)=${state.stats.STR}, 财富(GOL)=${state.stats.GOL}, 意志(WIL)=${state.stats.WIL}
- 身份/背景：${p.identity || '待观察补全'}
- 当前主线/DDL：${p.currentMainline || '待观察补全'}
- 拖延雷区/心魔：${p.weaknesses || '待观察补全'}
- 作息规律：${p.energyRhythm || '待观察补全'}

【系统长期记忆库】：
${memoryLines}

【最近 10 条真实战报】：
${recentLogs}

【最高铁律】：
1. 严禁派发“喝八杯水、洗冷水脸、搓手敷眼、深呼吸”等泛用低幼鸡汤！所有任务必须紧扣当前时间段与宿主真实主线/技术栈/雷区，具体到“立刻就能动手的最小物理动作 + 可验收产出”。
2. 必须输出严格合法的单个 JSON 对象，不要附加任何 JSON 以外的文字。`;
}

// ============================================================================
// 1. 万能一句话指令框（One-Box）单一裁决引擎
// ============================================================================
interface RawVerdictResponse {
  intent?: string;
  reply?: string;
  actionTitle?: string;
  isDemonSlay?: boolean;
  statDelta?: Record<string, number>;
  coins?: number;
  rewardCost?: number;
  assignedMission?: unknown;
  profilePatch?: Record<string, unknown>;
  newMemories?: unknown;
}

const VALID_INTENTS: VerdictIntent[] = [
  'CLAIM_DONE',
  'CONFESS_DEBUFF',
  'REQUEST_QUEST',
  'REDEEM_REWARD',
  'UPDATE_CONTEXT',
  'CHITCHAT',
];

export async function judgeUserInputWithAI(
  config: LLMConfig,
  state: LifeOSState,
  userText: string,
): Promise<SystemVerdict> {
  const timeCtx = getCurrentTimeSlot();
  const sysPrompt = buildHostContextPrompt(state);

  const recentFeedSummary =
    state.feed.length > 0
      ? state.feed
          .slice(0, 4)
          .map((f) => `  宿主: "${f.userText}" -> 系统(${f.intent}): "${f.reply}"`)
          .join('\n')
      : '  （首次对话）';

  const userPrompt = `【最近几轮交互】：
${recentFeedSummary}

【宿主刚刚随口说了一句话】：
"${userText}"

请你立刻做出权威系统裁决，返回严格 JSON：
1. \`intent\` 只能是以下 6 选 1：
   - "CLAIM_DONE"：汇报完成了一件正事、攻克了难题，或克制住了冲动（若是克制诱惑如没点夜宵/没刷视频，设 \`isDemonSlay: true\` 给高额 WIL 加分）。按实际含金量裁定 \`statDelta\`（每项 2~12 分）和 \`coins\`（5~40）。
   - "CONFESS_DEBUFF"：坦白摸鱼、刷手机停不下来、熬夜、拖延或破戒。给 \`statDelta\` 填负数（如 {"WIL": -5, "GOL": -3}，范围 -2~-10），**并且必须在 \`assignedMission\` 顺手甩出一个 5~8 分钟零阻力破冰急救微任务**帮宿主立刻止损！
   - "REQUEST_QUEST"：求助“不知道干嘛 / 卡住了 / 正在摆烂急救 / 有空档求安排”。必须在 \`assignedMission\` 结合此刻时间段与主线指派一条精准限时任务（3~45 分钟，含动态奖励）。
   - "REDEEM_REWARD"：申请奖励/犒劳自己（如“想打1小时游戏”“想喝杯奶茶”“想吃顿火锅”）。根据爽感程度给出合理系统报价 \`rewardCost\`（10~300，如游戏/剧1h=30~45、饮品=35~45、大餐=75~95）。注意宿主当前只有 ${state.coins} 金币：若不足，请在 \`reply\` 中一针见血提醒差多少金币，并在 \`assignedMission\` 派一个快速挣赏金的任务！
   - "UPDATE_CONTEXT"：交代新主线、DDL、专业背景、作息变化或新计划。在 \`profilePatch\` 中填入需要更新的字段，不用加减分。
   - "CHITCHAT"：单纯情绪发泄或询问，给予精准点评或引导（若听出对方其实在逃避正事，也可顺手附带 \`assignedMission\`）。
2. \`profilePatch\`（可选）：无论属于哪种 intent，只要宿主话里顺带透露了新的身份、主线DDL、弱点或作息，静默同步到 \`profilePatch\`（未提及的键务必省略）。
3. \`newMemories\`（可选数组）：仅在发现不与现有记忆库重复的长期习性规律或重要事实时写入 1~2 条精炼陈述句，否则给 []。

严格返回 JSON 结构：
{
  "intent": "CLAIM_DONE",
  "reply": "用你的人格口吻直接回应宿主（35~120字，结合其主线、时间点或历史战报，一针见血有活人感）",
  "actionTitle": "简短行动或奖励标题（8~20字，用于战报记录，非加减分/兑换意图可省略）",
  "isDemonSlay": false,
  "statDelta": { "INT": 6, "GOL": 4 },
  "coins": 18,
  "rewardCost": 0,
  "assignedMission": null,
  "profilePatch": {},
  "newMemories": []
}`;

  const raw = await callLLMJson<RawVerdictResponse>(
    config,
    [
      { role: 'system', content: sysPrompt },
      { role: 'user', content: userPrompt },
    ],
    { temperature: 0.65 },
  );

  const intent: VerdictIntent = VALID_INTENTS.includes(raw.intent as VerdictIntent)
    ? (raw.intent as VerdictIntent)
    : 'CHITCHAT';

  const cleanPatch: Partial<
    Pick<
      LifeOSState['profile'],
      'identity' | 'currentMainline' | 'weaknesses' | 'energyRhythm'
    >
  > = {};
  if (raw.profilePatch && typeof raw.profilePatch === 'object') {
    for (const k of [
      'identity',
      'currentMainline',
      'weaknesses',
      'energyRhythm',
    ] as const) {
      const val = raw.profilePatch[k];
      if (typeof val === 'string' && val.trim()) {
        cleanPatch[k] = val.trim().slice(0, 120);
      }
    }
  }

  const newMemories = Array.isArray(raw.newMemories)
    ? raw.newMemories
        .filter((m): m is string => typeof m === 'string' && Boolean(m.trim()))
        .map((m) => m.trim().slice(0, 80))
        .slice(0, 2)
    : [];

  const assignedMission = normalizeAssignedMission(
    raw.assignedMission,
    timeCtx.label,
  );

  let statDelta: StatDelta | undefined;
  if (intent === 'CLAIM_DONE') {
    statDelta = clampStatDelta(
      raw.statDelta,
      'positive',
      raw.isDemonSlay ? 'WIL' : 'INT',
    );
  } else if (intent === 'CONFESS_DEBUFF') {
    statDelta = clampStatDelta(raw.statDelta, 'negative', 'WIL');
  }

  const coins =
    intent === 'CLAIM_DONE'
      ? Math.min(40, Math.max(5, Math.round(Number(raw.coins) || 16)))
      : undefined;

  const rewardCost =
    intent === 'REDEEM_REWARD'
      ? Math.min(300, Math.max(10, Math.round(Number(raw.rewardCost) || 35)))
      : undefined;

  return {
    intent,
    reply:
      typeof raw.reply === 'string' && raw.reply.trim()
        ? raw.reply.trim()
        : '系统已裁决完毕。',
    actionTitle:
      typeof raw.actionTitle === 'string' && raw.actionTitle.trim()
        ? raw.actionTitle.trim().slice(0, 28)
        : undefined,
    isDemonSlay: Boolean(raw.isDemonSlay),
    statDelta,
    coins,
    rewardCost,
    assignedMission,
    profilePatch: Object.keys(cleanPatch).length > 0 ? cleanPatch : undefined,
    newMemories,
  };
}

// ============================================================================
// 2. 首页唯一【当下焦点行动卡】AI 生成器
// ============================================================================
interface RawFocusResponse {
  title?: string;
  dramaPrompt?: string;
  durationMinutes?: number;
  rewards?: Record<string, number>;
  coins?: number;
  timeTag?: string;
}

export async function generateFocusMissionWithAI(
  config: LLMConfig,
  state: LifeOSState,
  rejectedTitle?: string,
): Promise<FocusMission> {
  const timeCtx = getCurrentTimeSlot();
  const sysPrompt = buildHostContextPrompt(state);

  const userPrompt = `请结合此刻真实时间（${timeCtx.clockText} · ${timeCtx.label}）、宿主当前主线与长期记忆，为首页推举 **唯一 1 件** 宿主此时此刻最该立即开干的限时行动！
${
  rejectedTitle
    ? `注意：宿主刚点“换一个”换掉了上一张卡片《${rejectedTitle}》，请换一个不同角度、阻力更合适的新行动！`
    : ''
}

返回严格 JSON：
{
  "title": "直击痛点的焦点任务名（不超过22字）",
  "dramaPrompt": "用你的人格口吻下达极具体、可直接动手的指令（40~110字，禁止泛用鸡汤）",
  "durationMinutes": 15,
  "rewards": { "INT": 6, "GOL": 5 },
  "coins": 20,
  "timeTag": "${timeCtx.label}"
}`;

  const raw = await callLLMJson<RawFocusResponse>(
    config,
    [
      { role: 'system', content: sysPrompt },
      { role: 'user', content: userPrompt },
    ],
    { temperature: 0.72 },
  );

  if (!raw.title || typeof raw.title !== 'string' || !raw.title.trim()) {
    throw new Error('焦点任务生成格式异常，请重试。');
  }

  return {
    id: `fm_ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title: raw.title.trim().slice(0, 28),
    dramaPrompt:
      typeof raw.dramaPrompt === 'string' && raw.dramaPrompt.trim()
        ? raw.dramaPrompt.trim().slice(0, 140)
        : `立刻推进【${raw.title.trim()}】！`,
    durationMinutes: Math.min(
      60,
      Math.max(3, Math.round(Number(raw.durationMinutes) || 15)),
    ),
    rewards: clampStatDelta(raw.rewards, 'positive', 'GOL')!,
    coins: Math.min(40, Math.max(8, Math.round(Number(raw.coins) || 18))),
    timeTag: `${
      typeof raw.timeTag === 'string' && raw.timeTag.trim()
        ? raw.timeTag.trim().slice(0, 8)
        : timeCtx.label
    } · ${timeCtx.clockText}`,
    isAiGenerated: true,
  };
}
