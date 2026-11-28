import {
  SYSTEM_CONFIG,
  TIME_FALLBACK_MISSIONS,
  type FallbackMissionPoolKey,
} from '../config/systemConfig';
import type {
  ActiveMission,
  FocusMission,
  LifeOSState,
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

/** 根据当前时间段与宿主主线挑选一条离线焦点任务（支持排除上一条实现“换一个”） */
export function pickOfflineFocusMission(
  state: LifeOSState,
  excludeTitle?: string,
  poolOverride?: FallbackMissionPoolKey,
): FocusMission {
  const timeCtx = getCurrentTimeSlot();
  const poolKey = poolOverride ?? timeCtx.slot;
  const rawPool = TIME_FALLBACK_MISSIONS[poolKey];
  const filtered =
    excludeTitle && rawPool.length > 1
      ? rawPool.filter((m) => m.title !== excludeTitle)
      : rawPool;
  const template = filtered[Math.floor(Math.random() * filtered.length)];

  const mainline = state.profile.currentMainline.trim();
  const shortMainline =
    mainline.length > 26 ? `${mainline.slice(0, 26)}...` : mainline;

  const dramaPrompt = shortMainline
    ? `【主线锁定：${shortMainline}】${template.dramaPrompt}`
    : template.dramaPrompt;

  return {
    id: `fm_off_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title: template.title,
    dramaPrompt,
    durationMinutes: template.durationMinutes,
    rewards: { ...template.rewards },
    coins: template.coins,
    timeTag: `${template.timeTag ?? timeCtx.label} · ${timeCtx.clockText}`,
    isAiGenerated: false,
  };
}
