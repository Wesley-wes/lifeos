import {
  ORIGIN_ARCHETYPES,
  createDefaultNarrativeProfile,
  resolveDistinctAffinities,
} from '../config/narrativeConfig';
import {
  INITIAL_SHOP_REWARDS,
  STAT_KEYS,
  SYSTEM_CONFIG,
} from '../config/systemConfig';
import {
  ALL_TUTORIAL_STEPS,
  TUTORIAL_ACTION_STEPS,
  createCompletedTutorialState,
  createInitialTutorialState,
} from '../config/tutorialConfig';
import type {
  ActiveMission,
  FeedEntry,
  FocusMission,
  GrowthLogEntry,
  HostMemoryItem,
  HostProfile,
  LifeOSState,
  LogEntryType,
  NarrativeProfile,
  OriginArchetypeId,
  ShopReward,
  StatAffinityId,
  StatDelta,
  StatsMap,
  TutorialState,
  TutorialStatus,
  TutorialStepId,
  VerdictIntent,
} from '../types/system';

/** 生成本地日期键 YYYY-MM-DD */
export function getLocalDateKey(ts: number = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 格式化时间 HH:mm */
export function formatTimeHM(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 格式化友好日期标题（今天 / 昨天 / YYYY-MM-DD） */
export function formatFriendlyDate(dateKey: string): string {
  const todayKey = getLocalDateKey();
  const yesterdayKey = getLocalDateKey(Date.now() - 86400 * 1000);
  if (dateKey === todayKey) return `今天 · ${dateKey}`;
  if (dateKey === yesterdayKey) return `昨天 · ${dateKey}`;
  return dateKey;
}

/** 创建初始空白宿主隐藏画像 */
export function createInitialProfile(): HostProfile {
  return {
    identity: '',
    currentMainline: '',
    weaknesses: '',
    energyRhythm: '',
    memories: [],
    narrative: createDefaultNarrativeProfile('custom'),
    updatedAt: Date.now(),
  };
}

/** 创建全新初始状态（v4 多出身剧情化 + 首日新手引导架构） */
export function createInitialState(): LifeOSState {
  return {
    version: SYSTEM_CONFIG.SAVE_VERSION,
    hasBound: false,
    nickname: '觉醒者',
    profile: createInitialProfile(),
    stats: {
      INT: 0,
      CHA: 0,
      STR: 0,
      GOL: 0,
      WIL: 0,
    },
    totalExp: 0,
    coins: 0,
    activeMission: null,
    focusMission: null,
    feed: [],
    shopRewards: INITIAL_SHOP_REWARDS,
    logs: [],
    settings: {
      persona: 'savage',
      soundEnabled: true,
    },
    tutorial: createInitialTutorialState('not_started'),
  };
}

const VALID_ORIGIN_IDS: OriginArchetypeId[] = [
  'campus_tech',
  'career_break',
  'creator_solo',
  'exam_sprint',
  'custom',
];

const VALID_TUTORIAL_STATUSES: TutorialStatus[] = [
  'not_started',
  'in_progress',
  'completed',
  'skipped',
];

const VALID_VERDICT_INTENTS: VerdictIntent[] = [
  'CLAIM_DONE',
  'CONFESS_DEBUFF',
  'REQUEST_QUEST',
  'REDEEM_REWARD',
  'UPDATE_CONTEXT',
  'CHITCHAT',
];

const VALID_LOG_TYPES: LogEntryType[] = [
  'quest',
  'sudden',
  'demon',
  'debuff',
  'redeem',
  'levelup',
];

const VALID_REWARD_ICONS: ShopReward['iconName'][] = [
  'tv',
  'coffee',
  'moon',
  'utensils',
  'gamepad',
  'gift',
];

function toFiniteNumber(raw: unknown): number | null {
  if (typeof raw !== 'number' && typeof raw !== 'string') {
    return null;
  }
  if (typeof raw === 'string' && raw.trim() === '') {
    return null;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function sanitizeStatDeltaMap(raw: unknown, allowNegative: boolean): StatDelta | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const clean: StatDelta = {};
  for (const key of STAT_KEYS) {
    const val = Number((raw as Record<string, unknown>)[key]);
    if (!Number.isFinite(val) || val === 0) continue;
    const rounded = Math.round(val);
    if (rounded === 0) continue;
    if (!allowNegative && rounded < 0) continue;
    clean[key] = rounded;
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

function cleanNarrativeField(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/\$\{[^}]*\}/g, '')
    .replace(/\b(undefined|null|NaN)\b/gi, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

/** 清洗剧情人设档案（兼容 v1–v3 无 narrative 字段存档） */
function sanitizeNarrative(rawNarrative: unknown): NarrativeProfile {
  if (!rawNarrative || typeof rawNarrative !== 'object') {
    return createDefaultNarrativeProfile('custom');
  }
  const n = rawNarrative as Partial<NarrativeProfile>;
  const originId: OriginArchetypeId = VALID_ORIGIN_IDS.includes(
    n.originId as OriginArchetypeId,
  )
    ? (n.originId as OriginArchetypeId)
    : 'custom';

  const preset = ORIGIN_ARCHETYPES[originId];
  const baseDefaults = createDefaultNarrativeProfile(originId);

  const rawPrimary = STAT_KEYS.includes(n.primaryAffinity as StatAffinityId)
    ? (n.primaryAffinity as StatAffinityId)
    : preset.defaultPrimaryAffinity;
  const rawSecondary = STAT_KEYS.includes(n.secondaryAffinity as StatAffinityId)
    ? (n.secondaryAffinity as StatAffinityId)
    : preset.defaultSecondaryAffinity;
  const resolved = resolveDistinctAffinities(rawPrimary, rawSecondary);

  return {
    originId,
    originLabel: cleanNarrativeField(n.originLabel, baseDefaults.originLabel, 24),
    primaryAffinity: resolved.primary,
    secondaryAffinity: resolved.secondary,
    openingHook: cleanNarrativeField(n.openingHook, baseDefaults.openingHook, 160),
    storyActTitle: cleanNarrativeField(
      n.storyActTitle,
      baseDefaults.storyActTitle,
      32,
    ),
  };
}

/** 清洗首日新手引导状态（v1–v3 已绑定旧存档自动迁移为 completed，未绑定则为 not_started） */
function sanitizeTutorial(rawTutorial: unknown, hasBound: boolean): TutorialState {
  if (!rawTutorial || typeof rawTutorial !== 'object') {
    return hasBound
      ? createCompletedTutorialState()
      : createInitialTutorialState('not_started');
  }

  const t = rawTutorial as Partial<TutorialState>;
  const status: TutorialStatus = VALID_TUTORIAL_STATUSES.includes(
    t.status as TutorialStatus,
  )
    ? (t.status as TutorialStatus)
    : hasBound
      ? 'completed'
      : 'not_started';

  const rawSteps = Array.isArray(t.completedSteps) ? t.completedSteps : [];
  const stepSet = new Set<TutorialStepId>();
  for (const s of rawSteps) {
    if (TUTORIAL_ACTION_STEPS.includes(s as TutorialStepId)) {
      stepSet.add(s as TutorialStepId);
    }
  }
  const completedSteps = TUTORIAL_ACTION_STEPS.filter((s) => stepSet.has(s));

  const completedAt =
    Number.isFinite(Number(t.completedAt)) && Number(t.completedAt) > 0
      ? Number(t.completedAt)
      : undefined;

  if (status === 'completed') {
    return {
      status: 'completed',
      currentStep: 'COMPLETED',
      completedSteps:
        completedSteps.length > 0 ? completedSteps : [...TUTORIAL_ACTION_STEPS],
      completedAt: completedAt ?? Date.now(),
    };
  }

  if (status === 'not_started') {
    return createInitialTutorialState('not_started');
  }

  if (status === 'skipped') {
    const validStep = ALL_TUTORIAL_STEPS.includes(t.currentStep as TutorialStepId)
      ? (t.currentStep as TutorialStepId)
      : 'COMPLETED';
    return {
      status: 'skipped',
      currentStep: validStep,
      completedSteps,
      completedAt: completedAt ?? Date.now(),
    };
  }

  // status === 'in_progress'
  let currentStep: TutorialStepId =
    TUTORIAL_ACTION_STEPS.includes(t.currentStep as TutorialStepId)
      ? (t.currentStep as TutorialStepId)
      : TUTORIAL_ACTION_STEPS.find((s) => !stepSet.has(s)) ??
        'ACCEPT_OR_FINISH_QUEST';

  // 若 currentStep 已在 completedSteps 中，推进到下一个未完成步骤，避免脏状态卡死
  if (stepSet.has(currentStep)) {
    const nextPending = TUTORIAL_ACTION_STEPS.find((s) => !stepSet.has(s));
    if (!nextPending) {
      return createCompletedTutorialState(completedAt ?? Date.now());
    }
    currentStep = nextPending;
  }

  return {
    status: 'in_progress',
    currentStep,
    completedSteps,
  };
}

/** 清洗宿主深度画像与长期记忆列表 */
function sanitizeProfile(rawProfile: unknown): HostProfile {
  const fallback = createInitialProfile();
  if (!rawProfile || typeof rawProfile !== 'object') return fallback;
  const p = rawProfile as Partial<HostProfile>;

  const memories: HostMemoryItem[] = Array.isArray(p.memories)
    ? p.memories
        .map((m): HostMemoryItem | null => {
          if (!m || typeof m !== 'object') return null;
          const item = m as Partial<HostMemoryItem>;
          const cleanContent = cleanNarrativeField(item.content, '', 200);
          if (!cleanContent) return null;
          return {
            id:
              typeof item.id === 'string' && item.id.trim()
                ? item.id.trim()
                : `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            content: cleanContent,
            source: item.source === 'manual' ? 'manual' : 'ai',
            createdAt: Number.isFinite(Number(item.createdAt))
              ? Number(item.createdAt)
              : Date.now(),
          };
        })
        .filter((m): m is HostMemoryItem => m !== null)
        .slice(0, SYSTEM_CONFIG.MAX_MEMORIES)
    : [];

  return {
    identity: cleanNarrativeField(p.identity, '', 120),
    currentMainline: cleanNarrativeField(p.currentMainline, '', 120),
    weaknesses: cleanNarrativeField(p.weaknesses, '', 120),
    energyRhythm: cleanNarrativeField(p.energyRhythm, '', 120),
    memories,
    narrative: sanitizeNarrative(p.narrative),
    updatedAt: Number.isFinite(Number(p.updatedAt))
      ? Number(p.updatedAt)
      : Date.now(),
  };
}

/** 清洗焦点行动卡对象 */
function sanitizeFocusMission(raw: unknown): FocusMission | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<FocusMission>;
  const cleanTitle = cleanNarrativeField(obj.title, '', 60);
  if (!cleanTitle) return null;

  const cleanDramaPrompt = cleanNarrativeField(
    obj.dramaPrompt,
    cleanTitle,
    200,
  );
  const cleanTimeTag =
    typeof obj.timeTag === 'string'
      ? cleanNarrativeField(obj.timeTag, '', 24) || undefined
      : undefined;

  const cleanRewards: StatDelta = {};
  if (
    obj.rewards &&
    typeof obj.rewards === 'object' &&
    !Array.isArray(obj.rewards)
  ) {
    for (const key of STAT_KEYS) {
      const val = Number((obj.rewards as Record<string, unknown>)[key]);
      if (Number.isFinite(val) && val > 0) {
        cleanRewards[key] = Math.round(val);
      }
    }
  }

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `fm_${Date.now()}`,
    title: cleanTitle,
    dramaPrompt: cleanDramaPrompt,
    durationMinutes: Math.max(1, Math.round(Number(obj.durationMinutes) || 10)),
    rewards:
      Object.keys(cleanRewards).length > 0 ? cleanRewards : { WIL: 5 },
    coins: Math.max(0, Math.round(Number(obj.coins) || 15)),
    timeTag: cleanTimeTag,
    isAiGenerated: Boolean(obj.isAiGenerated),
  };
}

/** 清洗并恢复持久化倒计时任务（保障刷新后超时抓包状态不丢失） */
function sanitizeActiveMission(raw: unknown): ActiveMission | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<ActiveMission>;
  const mission = sanitizeFocusMission(obj.mission);
  if (!mission) return null;

  const isPaused = Boolean(obj.isPaused);
  const targetEndNum = toFiniteNumber(obj.targetEndTime);
  const targetEndTime =
    !isPaused && targetEndNum !== null ? targetEndNum : null;

  const parsedRem = toFiniteNumber(obj.remainingSeconds);
  const remainingSeconds =
    parsedRem !== null ? Math.max(0, Math.floor(parsedRem)) : mission.durationMinutes * 60;

  return {
    mission,
    startedAt: Number.isFinite(Number(obj.startedAt))
      ? Number(obj.startedAt)
      : Date.now(),
    targetEndTime,
    remainingSeconds,
    isPaused,
  };
}

/** 清洗首页 One-Box 裁决动态流列表 */
function sanitizeFeedEntries(rawFeed: unknown): FeedEntry[] {
  if (!Array.isArray(rawFeed)) return [];
  return rawFeed
    .map((rawItem, idx): FeedEntry | null => {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        return null;
      }
      const f = rawItem as Partial<FeedEntry>;
      if (typeof f.userText !== 'string' || typeof f.reply !== 'string') {
        return null;
      }
      const userText = cleanNarrativeField(f.userText, '', 400);
      const reply = cleanNarrativeField(f.reply, '', 800);
      if (!userText || !reply) return null;

      const intent: VerdictIntent = VALID_VERDICT_INTENTS.includes(
        f.intent as VerdictIntent,
      )
        ? (f.intent as VerdictIntent)
        : 'CHITCHAT';

      const badges = Array.isArray(f.badges)
        ? f.badges
            .filter((b): b is string => typeof b === 'string')
            .map((b) => cleanNarrativeField(b, '', 48))
            .filter(Boolean)
        : [];

      const parsedTs = toFiniteNumber(f.timestamp);
      const timestamp =
        parsedTs !== null && parsedTs > 0 ? parsedTs : Date.now();

      const id =
        typeof f.id === 'string' && f.id.trim()
          ? f.id.trim()
          : `fd_${timestamp}_${idx}`;

      return {
        id,
        timestamp,
        userText,
        intent,
        reply,
        badges,
        isAi: Boolean(f.isAi),
      };
    })
    .filter((item): item is FeedEntry => item !== null)
    .slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES);
}

/** 清洗成长战报日志列表 */
function sanitizeLogs(rawLogs: unknown): GrowthLogEntry[] {
  if (!Array.isArray(rawLogs)) return [];
  return rawLogs
    .map((rawItem, idx): GrowthLogEntry | null => {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        return null;
      }
      const l = rawItem as Partial<GrowthLogEntry>;
      const title = cleanNarrativeField(l.title, '', 160);
      if (!title) return null;

      const parsedTs = toFiniteNumber(l.timestamp);
      const timestamp =
        parsedTs !== null && parsedTs > 0 ? parsedTs : Date.now();

      const rawDateKey = typeof l.dateKey === 'string' ? l.dateKey.trim() : '';
      const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDateKey)
        ? rawDateKey
        : getLocalDateKey(timestamp);

      const type: LogEntryType = VALID_LOG_TYPES.includes(l.type as LogEntryType)
        ? (l.type as LogEntryType)
        : 'quest';

      const parsedCoin = toFiniteNumber(l.coinChange);
      const coinChange = parsedCoin !== null ? Math.round(parsedCoin) : 0;

      const statChanges = sanitizeStatDeltaMap(l.statChanges, true);

      const id =
        typeof l.id === 'string' && l.id.trim()
          ? l.id.trim()
          : `log_${timestamp}_${idx}`;

      const entry: GrowthLogEntry = {
        id,
        timestamp,
        dateKey,
        type,
        title,
        coinChange,
      };
      if (statChanges) entry.statChanges = statChanges;
      if (l.isCrit) entry.isCrit = true;
      const parsedLevel = Number(l.newLevel);
      if (Number.isFinite(parsedLevel) && parsedLevel > 0) {
        entry.newLevel = Math.round(parsedLevel);
      }
      if (typeof l.newRealm === 'string') {
        const cleanRealm = cleanNarrativeField(l.newRealm, '', 40);
        if (cleanRealm) entry.newRealm = cleanRealm;
      }
      return entry;
    })
    .filter((item): item is GrowthLogEntry => item !== null)
    .slice(0, SYSTEM_CONFIG.MAX_LOG_ENTRIES);
}

/** 清洗系统商城奖励列表（保留合法空货架 []；仅在非空且全损毁时回退默认） */
function sanitizeShopRewards(
  rawRewards: unknown,
  fallbackRewards: ShopReward[],
): ShopReward[] {
  if (!Array.isArray(rawRewards)) return fallbackRewards;
  if (rawRewards.length === 0) return [];

  const sanitized = rawRewards
    .map((rawItem, idx): ShopReward | null => {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        return null;
      }
      const r = rawItem as Partial<ShopReward>;
      const title = cleanNarrativeField(r.title, '', 48);
      if (!title) return null;

      const description = cleanNarrativeField(
        r.description,
        '凭自律实力兑换的专属犒赏',
        100,
      );

      const parsedCost = toFiniteNumber(r.cost);
      const cost =
        parsedCost !== null
          ? Math.max(5, Math.min(9999, Math.round(parsedCost)))
          : 20;

      const iconName: ShopReward['iconName'] = VALID_REWARD_ICONS.includes(
        r.iconName as ShopReward['iconName'],
      )
        ? (r.iconName as ShopReward['iconName'])
        : 'gift';

      const id =
        typeof r.id === 'string' && r.id.trim()
          ? r.id.trim()
          : `rw_${Date.now()}_${idx}`;

      return {
        id,
        title,
        description,
        cost,
        iconName,
        ...(r.isCustom ? { isCustom: true } : {}),
      };
    })
    .filter((item): item is ShopReward => item !== null);

  return sanitized.length > 0 ? sanitized : fallbackRewards;
}

/** 校验并清洗导入或读取的存档对象（无缝兼容 v1/v2 旧存档） */
export function sanitizeState(raw: unknown): LifeOSState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<LifeOSState>;

  if (!obj.stats || typeof obj.stats !== 'object' || Array.isArray(obj.stats)) {
    return null;
  }

  const fallback = createInitialState();
  const cleanStats: StatsMap = { ...fallback.stats };
  for (const key of STAT_KEYS) {
    const val = Number((obj.stats as Record<string, unknown>)[key]);
    cleanStats[key] = Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
  }

  const persona = obj.settings?.persona;
  const validPersona =
    persona === 'cold' || persona === 'flatter' || persona === 'savage'
      ? persona
      : fallback.settings.persona;

  const feed = sanitizeFeedEntries(obj.feed);
  const hasBound = Boolean(obj.hasBound);

  return {
    version: SYSTEM_CONFIG.SAVE_VERSION,
    hasBound,
    nickname: cleanNarrativeField(obj.nickname, fallback.nickname, 16),
    profile: sanitizeProfile(obj.profile),
    stats: cleanStats,
    totalExp: Number.isFinite(Number(obj.totalExp))
      ? Math.max(0, Math.round(Number(obj.totalExp)))
      : 0,
    coins: Number.isFinite(Number(obj.coins))
      ? Math.max(0, Math.round(Number(obj.coins)))
      : 0,
    activeMission: sanitizeActiveMission(obj.activeMission),
    focusMission: sanitizeFocusMission(obj.focusMission),
    feed,
    shopRewards: sanitizeShopRewards(obj.shopRewards, fallback.shopRewards),
    logs: sanitizeLogs(obj.logs),
    settings: {
      persona: validPersona,
      soundEnabled:
        typeof obj.settings?.soundEnabled === 'boolean'
          ? obj.settings.soundEnabled
          : fallback.settings.soundEnabled,
    },
    tutorial: sanitizeTutorial(obj.tutorial, hasBound),
  };
}

/** 从 localStorage 读取存档 */
export function loadStateFromStorage(): LifeOSState {
  try {
    const rawText = localStorage.getItem(SYSTEM_CONFIG.STORAGE_KEY);
    if (!rawText) return createInitialState();
    const parsed = JSON.parse(rawText);
    return sanitizeState(parsed) ?? createInitialState();
  } catch {
    return createInitialState();
  }
}

/** 保存存档到 localStorage */
export function saveStateToStorage(state: LifeOSState): void {
  try {
    localStorage.setItem(SYSTEM_CONFIG.STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 忽略极端隐私模式配额异常
  }
}

/** 将当前存档导出为 JSON 文件下载 */
export function exportStateAsJson(state: LifeOSState): void {
  const dateKey = getLocalDateKey();
  const fileName = `LifeOS_逆袭系统存档_${dateKey}.json`;
  const jsonText = JSON.stringify(state, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}
