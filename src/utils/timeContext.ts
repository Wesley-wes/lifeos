import {
  getOriginOngoingMissions,
  getOriginStarterMissions,
  resolveDistinctAffinities,
  type OriginMissionTemplate,
} from '../config/narrativeConfig';
import {
  PERSONA_META,
  STAT_KEYS,
  SYSTEM_CONFIG,
  TIME_FALLBACK_MISSIONS,
  type FallbackMissionPoolKey,
} from '../config/systemConfig';
import type {
  ActiveMission,
  FocusMission,
  LifeOSState,
  StatDelta,
  TimeSlotKey,
} from '../types/system';

export interface TimeSlotContext {
  slot: TimeSlotKey;
  label: string;
  clockText: string;
  strategyHint: string;
}

/** 获取当前真实时间段及系统行为策略建议 */
export function getCurrentTimeSlot(now: Date = new Date()): TimeSlotContext {
  const hour = now.getHours();
  const minute = String(now.getMinutes()).padStart(2, '0');
  const clockText = `${String(hour).padStart(2, '0')}:${minute}`;

  if (hour >= 23 || hour < 6) {
    return {
      slot: 'lateNight',
      label: '深夜警戒',
      clockText,
      strategyHint:
        '已进入深夜警戒区，严禁挖长耗时新坑，优先 5~10 分钟保存现场或立即断屏保睡眠',
    };
  }
  if (hour < 10) {
    return {
      slot: 'morning',
      label: '清晨破局',
      clockText,
      strategyHint:
        '意志力与皮质醇处于一日高点，优先强攻当前主线最难的第一步',
    };
  }
  if (hour < 14) {
    return {
      slot: 'midday',
      label: '午间间隙',
      clockText,
      strategyHint:
        '午间精力切换窗口，适合 10~15 分钟快速清扫闭环小节点或盲写复盘',
    };
  }
  if (hour < 19) {
    return {
      slot: 'afternoon',
      label: '午后主战',
      clockText,
      strategyHint:
        '日间主力输出时段，适合 25~40 分钟硬核交付推进或通过体能训练驱散昏沉',
    };
  }
  return {
    slot: 'evening',
    label: '晚间收割',
    clockText,
    strategyHint:
      '晚间黄金收割窗口，把白天欠下的关键主线节点推到可运行或可提交状态',
  };
}

/** 将秒数格式化为 MM:SS */
export function formatMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** 计算当前进行中任务的剩余秒数、超时秒数及是否触发🚨超时抓包 */
export function getMissionTimingStatus(
  active: ActiveMission,
  nowMs: number = Date.now(),
): {
  remainingSeconds: number;
  overdueSeconds: number;
  isOverdueTrap: boolean;
} {
  if (active.isPaused || active.targetEndTime === null) {
    return {
      remainingSeconds: Math.max(0, active.remainingSeconds),
      overdueSeconds: 0,
      isOverdueTrap: false,
    };
  }

  const diffMs = active.targetEndTime - nowMs;
  if (diffMs >= 0) {
    return {
      remainingSeconds: Math.ceil(diffMs / 1000),
      overdueSeconds: 0,
      isOverdueTrap: false,
    };
  }

  const overdueSeconds = Math.floor(-diffMs / 1000);
  const thresholdSeconds = SYSTEM_CONFIG.OVERDUE_TRAP_MINUTES * 60;
  return {
    remainingSeconds: 0,
    overdueSeconds,
    isOverdueTrap: overdueSeconds >= thresholdSeconds,
  };
}

export interface PickMissionOptions {
  excludeTitle?: string;
  poolOverride?: FallbackMissionPoolKey;
  isStarter?: boolean;
}

function cleanContextFragment(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\$\{[^}]*\}/g, '')
    .replace(/\b(undefined|null|NaN)\b/gi, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function extractMainlineKeywords(mainline: string): string[] {
  const cleaned = cleanContextFragment(mainline, 48);
  if (!cleaned) return [];
  const tokens = cleaned
    .split(/[\s,，。、；;：:/\-|]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  return Array.from(new Set(tokens)).slice(0, 6);
}

/** 根据当前时间段、宿主出身与主修倾向挑选一条离线焦点任务（支持排除上一条实现“换一个”） */
export function pickOfflineFocusMission(
  state: LifeOSState,
  optionsOrExcludeTitle?: string | PickMissionOptions,
  legacyPoolOverride?: FallbackMissionPoolKey,
): FocusMission {
  const opts: PickMissionOptions =
    typeof optionsOrExcludeTitle === 'string'
      ? {
          excludeTitle: optionsOrExcludeTitle,
          poolOverride: legacyPoolOverride,
        }
      : {
          ...(optionsOrExcludeTitle ?? {}),
          poolOverride:
            optionsOrExcludeTitle?.poolOverride ?? legacyPoolOverride,
        };

  const timeCtx = getCurrentTimeSlot();
  const poolKey: FallbackMissionPoolKey = opts.poolOverride ?? timeCtx.slot;
  const narrative = state.profile?.narrative;
  const originId = narrative?.originId ?? 'custom';
  const originLabel =
    cleanContextFragment(narrative?.originLabel, 24) || '逆袭线宿主';
  const { primary: primaryAffinity, secondary: secondaryAffinity } =
    resolveDistinctAffinities(
      narrative?.primaryAffinity ?? 'INT',
      narrative?.secondaryAffinity ?? 'WIL',
    );

  const mainline = cleanContextFragment(state.profile?.currentMainline, 48);
  const shortMainline =
    mainline.length > 24 ? `${mainline.slice(0, 24)}…` : mainline;

  const isStarter =
    opts.isStarter ??
    (state.logs.length === 0 &&
      !state.activeMission &&
      !state.focusMission &&
      !opts.excludeTitle &&
      !opts.poolOverride);

  const excludeTitle =
    opts.excludeTitle ?? (isStarter ? undefined : state.focusMission?.title);

  // 组装候选池：出身专属任务 + 当前时段通用任务
  const slotPool: OriginMissionTemplate[] = TIME_FALLBACK_MISSIONS[poolKey].map(
    (m) => ({
      ...m,
      rewards: { ...m.rewards },
      slotTags: [poolKey],
    }),
  );

  let candidates: OriginMissionTemplate[];
  if (poolKey === 'rescue') {
    const originRescue = [
      ...getOriginStarterMissions(originId, mainline),
      ...getOriginOngoingMissions(originId),
    ].filter(
      (m) => m.durationMinutes <= 12 || m.slotTags?.includes('rescue'),
    );
    candidates = [...originRescue, ...slotPool];
  } else if (isStarter) {
    candidates = [
      ...getOriginStarterMissions(originId, mainline),
      ...slotPool,
    ];
  } else {
    const originOngoing = getOriginOngoingMissions(originId).filter(
      (m) => timeCtx.slot !== 'lateNight' || m.durationMinutes <= 15,
    );
    candidates = [...originOngoing, ...slotPool];
  }

  // 排除当前正在展示的任务标题，保证“换一个”绝不原地重复
  const deduplicated =
    excludeTitle && candidates.some((c) => c.title !== excludeTitle)
      ? candidates.filter((c) => c.title !== excludeTitle)
      : candidates;

  const keywords = extractMainlineKeywords(mainline);

  // 按出身、首日破局、主/副修属性、时段及主线相关性打分排序
  const scored = deduplicated
    .map((candidate) => {
      let score = 0;
      if (isStarter && candidate.isStarter) score += 60;
      if (candidate.originTags?.includes(originId)) {
        score += 35;
      } else if (candidate.originTags && !candidate.originTags.includes(originId)) {
        score -= 25;
      }

      const pVal = candidate.rewards[primaryAffinity] ?? 0;
      if (pVal > 0) score += 25 + pVal;

      const sVal = candidate.rewards[secondaryAffinity] ?? 0;
      if (secondaryAffinity !== primaryAffinity && sVal > 0) {
        score += 12 + sVal;
      }

      if (candidate.slotTags?.includes(poolKey)) score += 15;

      if (keywords.length > 0) {
        const textBlob = `${candidate.title} ${candidate.dramaPrompt}`;
        if (keywords.some((kw) => textBlob.includes(kw))) {
          score += 10;
        }
      }

      return { candidate, score };
    })
    .sort((a, b) => b.score - a.score);

  let template: OriginMissionTemplate;
  if (isStarter || scored.length === 1) {
    template = scored[0].candidate;
  } else {
    const topScore = scored[0].score;
    const topBand = scored
      .filter((item) => item.score >= topScore - 12)
      .slice(0, 3);
    template = topBand[Math.floor(Math.random() * topBand.length)].candidate;
  }

  // 按主修属性微调奖励，确保完成任务必定回馈宿主的构筑方向
  const shapedRewards: StatDelta = { ...template.rewards };
  const activeKeyCount = STAT_KEYS.filter(
    (k) => (shapedRewards[k] ?? 0) > 0,
  ).length;
  if ((shapedRewards[primaryAffinity] ?? 0) === 0) {
    if (activeKeyCount < 4) {
      shapedRewards[primaryAffinity] = 2;
    }
  } else {
    shapedRewards[primaryAffinity] = Math.min(
      12,
      (shapedRewards[primaryAffinity] ?? 0) + 1,
    );
  }

  // 组装安全、无占位符、带人格/主线上下文的行动指令
  const personaMeta = PERSONA_META[state.settings.persona] ?? PERSONA_META.savage;
  let dramaPrompt = template.dramaPrompt;
  if (!dramaPrompt.startsWith('【首日主线：')) {
    dramaPrompt = shortMainline
      ? `【主线锁定：${shortMainline}】${dramaPrompt}`
      : `【${originLabel}】${dramaPrompt}`;
  } else if (isStarter) {
    dramaPrompt = `${personaMeta.scanHeader} ${dramaPrompt}`;
  }

  return {
    id: `fm_off_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title: template.title,
    dramaPrompt,
    durationMinutes: template.durationMinutes,
    rewards: shapedRewards,
    coins: template.coins,
    timeTag: `${template.timeTag ?? timeCtx.label} · ${timeCtx.clockText}`,
    isAiGenerated: false,
  };
}
