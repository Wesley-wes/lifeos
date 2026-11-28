import {
  INITIAL_SHOP_REWARDS,
  STAT_KEYS,
  SYSTEM_CONFIG,
} from '../config/systemConfig';
import type {
  ActiveMission,
  FeedEntry,
  FocusMission,
  HostMemoryItem,
  HostProfile,
  LifeOSState,
  StatsMap,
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
    updatedAt: Date.now(),
  };
}

/** 创建全新初始状态（v3 One-Box 全托管架构） */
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
  };
}

/** 清洗宿主深度画像与长期记忆列表 */
function sanitizeProfile(rawProfile: unknown): HostProfile {
  const fallback = createInitialProfile();
  if (!rawProfile || typeof rawProfile !== 'object') return fallback;
  const p = rawProfile as Partial<HostProfile>;

  const memories: HostMemoryItem[] = Array.isArray(p.memories)
    ? p.memories
        .filter(
          (m): m is HostMemoryItem =>
            Boolean(m && typeof m.content === 'string' && m.content.trim()),
        )
        .slice(0, SYSTEM_CONFIG.MAX_MEMORIES)
    : [];

  return {
    identity: typeof p.identity === 'string' ? p.identity.trim() : '',
    currentMainline:
      typeof p.currentMainline === 'string' ? p.currentMainline.trim() : '',
    weaknesses: typeof p.weaknesses === 'string' ? p.weaknesses.trim() : '',
    energyRhythm: typeof p.energyRhythm === 'string' ? p.energyRhythm.trim() : '',
    memories,
    updatedAt: Number.isFinite(Number(p.updatedAt))
      ? Number(p.updatedAt)
      : Date.now(),
  };
}

/** 清洗焦点行动卡对象 */
function sanitizeFocusMission(raw: unknown): FocusMission | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<FocusMission>;
  if (typeof obj.title !== 'string' || !obj.title.trim()) return null;

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : `fm_${Date.now()}`,
    title: obj.title.trim(),
    dramaPrompt:
      typeof obj.dramaPrompt === 'string' && obj.dramaPrompt.trim()
        ? obj.dramaPrompt.trim()
        : obj.title.trim(),
    durationMinutes: Math.max(1, Math.round(Number(obj.durationMinutes) || 10)),
    rewards:
      obj.rewards && typeof obj.rewards === 'object'
        ? obj.rewards
        : { WIL: 5 },
    coins: Math.max(0, Math.round(Number(obj.coins) || 15)),
    timeTag: typeof obj.timeTag === 'string' ? obj.timeTag : undefined,
    isAiGenerated: Boolean(obj.isAiGenerated),
  };
}

/** 清洗并恢复持久化倒计时任务（保障刷新后超时抓包状态不丢失） */
function sanitizeActiveMission(raw: unknown): ActiveMission | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<ActiveMission>;
  const mission = sanitizeFocusMission(obj.mission);
  if (!mission) return null;

  const isPaused = Boolean(obj.isPaused);
  const targetEndTime =
    !isPaused && Number.isFinite(Number(obj.targetEndTime))
      ? Number(obj.targetEndTime)
      : null;

  return {
    mission,
    startedAt: Number.isFinite(Number(obj.startedAt))
      ? Number(obj.startedAt)
      : Date.now(),
    targetEndTime,
    remainingSeconds: Math.max(
      0,
      Math.round(Number(obj.remainingSeconds) || mission.durationMinutes * 60),
    ),
    isPaused,
  };
}

/** 校验并清洗导入或读取的存档对象（无缝兼容 v1/v2 旧存档） */
export function sanitizeState(raw: unknown): LifeOSState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<LifeOSState>;

  if (!obj.stats || typeof obj.stats !== 'object') return null;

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

  const feed: FeedEntry[] = Array.isArray(obj.feed)
    ? obj.feed
        .filter(
          (f): f is FeedEntry =>
            Boolean(f && typeof f.userText === 'string' && typeof f.reply === 'string'),
        )
        .slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES)
    : [];

  return {
    version: SYSTEM_CONFIG.SAVE_VERSION,
    hasBound: Boolean(obj.hasBound),
    nickname:
      typeof obj.nickname === 'string' && obj.nickname.trim()
        ? obj.nickname.trim().slice(0, 16)
        : fallback.nickname,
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
    shopRewards:
      Array.isArray(obj.shopRewards) && obj.shopRewards.length > 0
        ? obj.shopRewards
        : fallback.shopRewards,
    logs: Array.isArray(obj.logs)
      ? obj.logs.slice(0, SYSTEM_CONFIG.MAX_LOG_ENTRIES)
      : [],
    settings: {
      persona: validPersona,
      soundEnabled:
        typeof obj.settings?.soundEnabled === 'boolean'
          ? obj.settings.soundEnabled
          : fallback.settings.soundEnabled,
    },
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
  URL.revokeObjectURL(url);
}
