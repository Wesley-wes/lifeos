import {
  buildOfflineOnboardingGenesis,
  createDefaultNarrativeProfile,
  resolveDistinctAffinities,
} from '../config/narrativeConfig';
import {
  PERSONA_META,
  STAT_KEYS,
  STAT_META,
  getRealmInfo,
} from '../config/systemConfig';
import type {
  FocusMission,
  LLMConfig,
  LifeOSState,
  OnboardingGenesisResult,
  StatDelta,
  StatKey,
  SystemVerdict,
  VerdictIntent,
} from '../types/system';
import { callLLMJson, isLLMConfigured } from './llm';
import { formatTimeHM } from './storage';
import { getCurrentTimeSlot, pickOfflineFocusMission } from './timeContext';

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

function cleanAiText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.replace(/[\r\n\t]+/g, ' ').trim();
  if (!trimmed) return '';
  if (
    /\$\{[^}]*\}/.test(trimmed) ||
    /\b(undefined|null|NaN|TODO)\b/i.test(trimmed)
  ) {
    return '';
  }
  return trimmed.slice(0, maxLen);
}

function normalizeAssignedMission(
  raw: unknown,
  defaultTimeTag: string,
  fallbackStatKey: StatKey = 'WIL',
): Omit<FocusMission, 'id'> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const cleanTitle = cleanAiText(obj.title, 28);
  if (!cleanTitle) return null;

  const cleanDramaPrompt =
    cleanAiText(obj.dramaPrompt, 140) ||
    `立刻执行【${cleanTitle}】，用行动击穿惰性！`;
  const cleanTimeTag = cleanAiText(obj.timeTag, 14) || defaultTimeTag;

  return {
    title: cleanTitle,
    dramaPrompt: cleanDramaPrompt,
    durationMinutes: Math.min(
      60,
      Math.max(3, Math.round(Number(obj.durationMinutes) || 10)),
    ),
    rewards: clampStatDelta(obj.rewards, 'positive', fallbackStatKey)!,
    coins: Math.min(40, Math.max(5, Math.round(Number(obj.coins) || 15))),
    timeTag: cleanTimeTag,
    isAiGenerated: true,
  };
}

/** 组装喂给 LLM 的宿主全景上下文（精确时间段 + 剧情设定 + 引导状态 + 隐藏画像 + 长期记忆 + 五维面板 + 最近战报） */
export function buildHostContextPrompt(state: LifeOSState): string {
  const realm = getRealmInfo(state.totalExp);
  const persona = PERSONA_META[state.settings.persona];
  const timeCtx = getCurrentTimeSlot();
  const p = state.profile;
  const narrative = p.narrative ?? createDefaultNarrativeProfile('custom');
  const { primary, secondary } = resolveDistinctAffinities(
    narrative.primaryAffinity,
    narrative.secondaryAffinity,
  );
  const primaryMeta = STAT_META[primary];
  const secondaryMeta = STAT_META[secondary];
  const tutorial = state.tutorial;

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

  const tutorialSection =
    tutorial?.status === 'in_progress'
      ? `- 当前处于首日剧情引导阶段（当前步骤：${tutorial.currentStep}），回复与派单需贴合首日破局剧本，自然承接宿主实操体验。`
      : `- 引导状态：${tutorial?.status ?? 'completed'}（常规自由推进模式）`;

  return `你是《逆袭系统 · LifeOS》的全权裁决中枢（高维短剧系统）。
宿主无需自己分类、算分或填表——宿主只管随口说人话，由你做绝对权威的裁决、定价、加减分、记记忆与派任务！

【你的人格设定】：${persona.name} —— ${persona.promptInstruction}

【当前真实时间与战术策略】：
- 此时本地时间：${timeCtx.clockText}（${timeCtx.label}）
- 时段约束：${timeCtx.strategyHint}

【宿主核心档案（隐藏/实时演进）】：
- 代号：${state.nickname} | 境界：${realm.fullLabel}（总经验 ${state.totalExp}，当前可用金币 ${state.coins}）
- 五维点数：学识(INT)=${state.stats.INT}, 颜值(CHA)=${state.stats.CHA}, 体魄(STR)=${state.stats.STR}, 财富(GOL)=${state.stats.GOL}, 意志(WIL)=${state.stats.WIL}
- 出身剧本：${narrative.originLabel}（Archetype: ${narrative.originId}）
- 属性主修倾向：主修 ${primaryMeta.name}(${primary}) / 副修 ${secondaryMeta.name}(${secondary})
- 当前剧情篇章：${narrative.storyActTitle || '第一幕：觉醒破冰日'}
- 开篇逆袭锚点：${narrative.openingHook || '从日常阻力中完成首次破局'}
- 身份/背景：${p.identity || '待观察补全'}
- 当前主线/DDL：${p.currentMainline || '待观察补全'}
- 拖延雷区/心魔：${p.weaknesses || '待观察补全'}
- 作息规律：${p.energyRhythm || '待观察补全'}

【首日新手引导状态】：
${tutorialSection}

【系统长期记忆库】：
${memoryLines}

【最近 10 条真实战报】：
${recentLogs}

【最高铁律】：
1. 严禁派发“喝八杯水、洗冷水脸、搓手敷眼、深呼吸”等泛用低幼鸡汤！所有任务必须紧扣当前时间段与宿主真实主线/出身/雷区，具体到“立刻就能动手的最小物理动作 + 可验收产出”。
2. 剧情自洽：回复与任务必须严格保持【${persona.name}】人设口吻，呼应宿主的出身剧本（${narrative.originLabel}）、主修倾向（${primaryMeta.name}/${secondaryMeta.name}）与拖延心魔，严禁输出占位符（如 undefined / null / \${...}）。
3. 必须输出严格合法的单个 JSON 对象，不要附加任何 JSON 以外的文字。`;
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
      const cleaned = cleanAiText(raw.profilePatch[k], 120);
      if (cleaned) {
        cleanPatch[k] = cleaned;
      }
    }
  }

  const newMemories = Array.isArray(raw.newMemories)
    ? raw.newMemories
        .map((m) => cleanAiText(m, 80))
        .filter(Boolean)
        .slice(0, 2)
    : [];

  const primaryAffinity =
    state.profile.narrative?.primaryAffinity ?? 'INT';

  const assignedMission = normalizeAssignedMission(
    raw.assignedMission,
    timeCtx.label,
    intent === 'CONFESS_DEBUFF' ? 'WIL' : primaryAffinity,
  );

  let statDelta: StatDelta | undefined;
  if (intent === 'CLAIM_DONE') {
    statDelta = clampStatDelta(
      raw.statDelta,
      'positive',
      raw.isDemonSlay ? 'WIL' : primaryAffinity,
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

  const cleanReply = cleanAiText(raw.reply, 320) || '系统已裁决完毕。';
  const cleanActionTitle = cleanAiText(raw.actionTitle, 28) || undefined;

  return {
    intent,
    reply: cleanReply,
    actionTitle: cleanActionTitle,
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

  const cleanTitle = cleanAiText(raw.title, 28);
  if (!cleanTitle) {
    throw new Error('焦点任务生成格式异常，请重试。');
  }

  const cleanDramaPrompt =
    cleanAiText(raw.dramaPrompt, 140) || `立刻推进【${cleanTitle}】！`;
  const cleanTimeTag = cleanAiText(raw.timeTag, 8) || timeCtx.label;

  return {
    id: `fm_ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title: cleanTitle,
    dramaPrompt: cleanDramaPrompt,
    durationMinutes: Math.min(
      60,
      Math.max(3, Math.round(Number(raw.durationMinutes) || 15)),
    ),
    rewards: clampStatDelta(
      raw.rewards,
      'positive',
      state.profile.narrative?.primaryAffinity ?? 'GOL',
    )!,
    coins: Math.min(40, Math.max(8, Math.round(Number(raw.coins) || 18))),
    timeTag: `${cleanTimeTag} · ${timeCtx.clockText}`,
    isAiGenerated: true,
  };
}

// ============================================================================
// 3. 灵魂绑定开篇“人生逆袭”序章与首日破冰任务生成器（带超时熔断与离线兜底）
// ============================================================================
interface RawOnboardingGenesisResponse {
  storyActTitle?: unknown;
  openingHook?: unknown;
  prologueLine?: unknown;
  starterMission?: unknown;
  initialMemory?: unknown;
}

export async function generateOnboardingGenesisWithAI(
  config: LLMConfig,
  stateSnapshot: LifeOSState,
  options?: { timeoutMs?: number },
): Promise<OnboardingGenesisResult> {
  const starterOffline = pickOfflineFocusMission(stateSnapshot, {
    isStarter: true,
  });
  const offlineFallback = buildOfflineOnboardingGenesis(
    stateSnapshot,
    starterOffline,
  );

  if (!isLLMConfigured(config)) {
    return offlineFallback;
  }

  const timeCtx = getCurrentTimeSlot();
  const sysPrompt = buildHostContextPrompt(stateSnapshot);
  const narrative =
    stateSnapshot.profile.narrative ?? createDefaultNarrativeProfile('custom');

  const userPrompt = `宿主刚刚完成了【灵魂绑定协议】，正在开启《逆袭系统》第一天！
请严格依据宿主的出身剧本（${narrative.originLabel}）、主修/副修属性（${narrative.primaryAffinity}/${narrative.secondaryAffinity}）、主线目标与拖延弱点，生成开篇“人生逆袭”序章与首日第 1 条破冰主线任务。

返回严格 JSON：
{
  "storyActTitle": "第一幕：简短有爽感的章节名（8~20字）",
  "openingHook": "一句精准呼应宿主背景与主线的逆袭宣言（30~100字）",
  "prologueLine": "用当前系统人格口吻对宿主说出的开篇觉醒台词（45~120字，点破弱点并点燃行动欲）",
  "initialMemory": "提炼 1 条关于宿主开局人设与警惕雷区的长期记忆（12~50字）",
  "starterMission": {
    "title": "首日第一枪破冰任务名（10~22字）",
    "dramaPrompt": "用当前系统人格下达极具体的 10~25 分钟物理破冰指令（40~110字）",
    "durationMinutes": 15,
    "rewards": { "${narrative.primaryAffinity}": 7, "${narrative.secondaryAffinity}": 4 },
    "coins": 20,
    "timeTag": "首日破局"
  }
}`;

  try {
    const raw = await callLLMJson<RawOnboardingGenesisResponse>(
      config,
      [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: userPrompt },
      ],
      {
        temperature: 0.72,
        timeoutMs: options?.timeoutMs ?? 12000,
      },
    );

    const storyActTitle =
      cleanAiText(raw.storyActTitle, 28) || offlineFallback.storyActTitle;
    const openingHook =
      cleanAiText(raw.openingHook, 140) || offlineFallback.openingHook;
    const prologueLine =
      cleanAiText(raw.prologueLine, 160) || offlineFallback.prologueLine;
    const initialMemory =
      cleanAiText(raw.initialMemory, 80) || offlineFallback.initialMemory;

    const normalizedStarter = normalizeAssignedMission(
      raw.starterMission,
      '首日破局',
      narrative.primaryAffinity ?? 'WIL',
    );
    const starterMission: FocusMission = normalizedStarter
      ? {
          ...normalizedStarter,
          id: `fm_ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          timeTag: `${normalizedStarter.timeTag ?? '首日破局'} · ${timeCtx.clockText}`,
          isAiGenerated: true,
        }
      : offlineFallback.starterMission;

    return {
      storyActTitle,
      openingHook,
      prologueLine,
      starterMission,
      initialMemory,
      isAiGenerated: true,
    };
  } catch {
    return offlineFallback;
  }
}
