import { useEffect, useState } from 'react';
import { PERSONA_META, STAT_KEYS, STAT_META } from '../config/systemConfig';
import type {
  ActiveMission,
  FocusMission,
  PersonaType,
  StatKey,
} from '../types/system';
import {
  formatMMSS,
  getCurrentTimeSlot,
  getMissionTimingStatus,
} from '../utils/timeContext';

interface FocusMissionCardProps {
  persona: PersonaType;
  hasLLMKey: boolean;
  focusMission: FocusMission | null;
  activeMission: ActiveMission | null;
  isRefreshing: boolean;
  onAcceptMission: () => void;
  onRefreshMission: () => void;
  onTogglePause: () => void;
  onAbandonMission: () => void;
  onCompleteMission: () => void;
  onConfessOverdue: () => void;
}

function getCornerTag(rawTimeTag: string | undefined, fallback: string): string {
  return rawTimeTag?.split('·')[0]?.trim() || fallback;
}

function guardScanHeader(prompt: string, persona: PersonaType): string {
  const scanHeader = PERSONA_META[persona].scanHeader;
  return prompt.startsWith(scanHeader) ? prompt : `${scanHeader}${prompt}`;
}

function renderRewardLine(
  durationMinutes: number,
  rewards: Partial<Record<StatKey, number>>,
  coins: number,
) {
  const statTokens = STAT_KEYS.reduce<string[]>((acc, k) => {
    const v = rewards[k];
    if (v && v > 0) {
      acc.push(`${STAT_META[k].name} +${v}`);
    }
    return acc;
  }, []);

  const prefix = [ `${durationMinutes} MIN`, ...statTokens ].join('  ·  ');

  return (
    <p className="mt-3 font-mono text-[11px] font-medium tracking-wide text-[#8E9099]">
      <span>{prefix}</span>
      <span className="mx-1.5 text-[#8E9099]/70">·</span>
      <span className="font-bold text-[#FACC15]">+{coins}G</span>
    </p>
  );
}

/** 首页中央唯一焦点行动卡（Persona 杂志海报级唯一实心锚点，零框套框） */
export function FocusMissionCard({
  persona,
  hasLLMKey,
  focusMission,
  activeMission,
  isRefreshing,
  onAcceptMission,
  onRefreshMission,
  onTogglePause,
  onAbandonMission,
  onCompleteMission,
  onConfessOverdue,
}: FocusMissionCardProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  // 每秒刷新倒计时与超时检测（支持后台切回瞬间响应）
  useEffect(() => {
    if (!activeMission) return;
    setNowMs(Date.now());
    if (activeMission.isPaused) return;
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(timer);
  }, [activeMission]);

  // 形态 1 & 2：存在进行中任务（判断是否触发超时抓包）
  if (activeMission) {
    const timing = getMissionTimingStatus(activeMission, nowMs);
    const mission = activeMission.mission;
    const totalSec = Math.max(1, mission.durationMinutes * 60);
    const progressPct = Math.min(
      100,
      Math.max(0, (timing.remainingSeconds / totalSec) * 100),
    );
    const overdueMins = Math.max(1, Math.floor(timing.overdueSeconds / 60));

    // 状态 1：超时抓包审讯态
    if (timing.isOverdueTrap) {
      return (
        <section className="bg-[#121317] border-l-[3px] border-l-[#E60012] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex -skew-x-12 bg-[#E60012] px-2.5 py-0.5 font-mono text-[11px] font-black tracking-wider text-[#F4F4F0]">
              <span className="inline-block skew-x-12">
                超时 +{overdueMins}M
              </span>
            </span>
            <button
              type="button"
              onClick={onAbandonMission}
              className="shrink-0 text-xs font-bold text-[#8E9099] transition hover:text-[#F4F4F0]"
            >
              作废重开
            </button>
          </div>

          <h3 className="mt-4 text-[20px] font-black leading-snug tracking-tight text-[#F4F4F0] [overflow-wrap:anywhere]">
            {mission.title}
          </h3>
          <p className="mt-2 text-[13px] leading-relaxed text-[#8E9099]">
            这个 {mission.durationMinutes} 分钟任务已经超时 {overdueMins} 分钟了——老实交代：你是早就干完忘了交差，还是又被手机拐跑摸鱼了？
          </p>

          <button
            type="button"
            data-testid="focus-complete-btn"
            onClick={onCompleteMission}
            className="mt-5 w-full p-chamfer-sm bg-[#F4F4F0] py-3.5 text-sm font-black tracking-wider text-[#09090B] transition hover:bg-[#F4F4F0]/90 active:translate-y-px"
          >
            已完 · 领奖
          </button>

          <button
            type="button"
            onClick={onConfessOverdue}
            className="mt-3 block w-full py-1 text-center text-xs font-bold text-[#E60012] transition hover:underline"
          >
            认罚急救
          </button>
        </section>
      );
    }

    // 状态 2：正常倒计时进行态
    const promptText = guardScanHeader(mission.dramaPrompt, persona);

    return (
      <section className="bg-[#121317] border-l-[3px] border-l-[#FACC15] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex -skew-x-12 bg-[#FACC15] px-2.5 py-0.5 font-mono text-[11px] font-black tracking-wider text-[#09090B]">
            <span className="inline-block skew-x-12">
              推进中 · {mission.durationMinutes}M
            </span>
          </span>

          <div className="flex shrink-0 items-center gap-3 text-xs font-bold">
            <button
              type="button"
              onClick={onTogglePause}
              className="text-[#8E9099] transition hover:text-[#F4F4F0]"
            >
              {activeMission.isPaused ? '继续' : '暂停'}
            </button>

            <button
              type="button"
              onClick={onAbandonMission}
              className="text-[#8E9099] transition hover:text-[#E60012]"
            >
              放弃
            </button>
          </div>
        </div>

        <h3 className="mt-4 text-[20px] font-black leading-snug tracking-tight text-[#F4F4F0] [overflow-wrap:anywhere]">
          {mission.title}
        </h3>
        <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-[#8E9099]">
          {promptText}
        </p>

        {/* 无框超大居中倒计时 + 3px 细进度条 */}
        <div className="my-6 text-center">
          <div className="font-mono text-[52px] font-black leading-none tracking-tight tabular-nums text-[#F4F4F0] sm:text-[56px]">
            {formatMMSS(timing.remainingSeconds)}
          </div>
          <div className="mt-2 text-[11px] font-bold tracking-widest text-[#8E9099]">
            {timing.remainingSeconds === 0
              ? '时间到 · 可交差'
              : activeMission.isPaused
                ? '已暂停'
                : '心流推进中'}
          </div>
          <div className="mt-4 h-[3px] w-full bg-[#23242A]">
            <div
              style={{ width: `${progressPct}%` }}
              className={`h-full transition-all duration-300 ${
                timing.remainingSeconds <= 30 ? 'bg-[#E60012]' : 'bg-[#FACC15]'
              }`}
            />
          </div>
        </div>

        {renderRewardLine(
          mission.durationMinutes,
          mission.rewards,
          mission.coins,
        )}

        <button
          type="button"
          data-testid="focus-complete-btn"
          onClick={onCompleteMission}
          className="mt-5 w-full p-chamfer-sm bg-[#E60012] py-3.5 text-sm font-black tracking-wider text-[#F4F4F0] transition hover:bg-[#E60012]/90 active:translate-y-px"
        >
          干完了 · 领奖
        </button>
      </section>
    );
  }

  // 状态 3：当下时间感知推荐唯一焦点卡
  const timeCtx = getCurrentTimeSlot();
  const displayMission = focusMission;
  const slotLabel = getCornerTag(displayMission?.timeTag, timeCtx.label);

  return (
    <section className="bg-[#121317] border-l-[3px] border-l-[#E60012] p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex -skew-x-12 bg-[#E60012] px-2.5 py-0.5 font-mono text-[11px] font-black tracking-wider text-[#F4F4F0]">
          <span className="inline-block skew-x-12">MISSION · {slotLabel}</span>
        </span>

        <button
          type="button"
          data-testid="focus-refresh-btn"
          disabled={isRefreshing}
          onClick={onRefreshMission}
          className="shrink-0 text-xs font-bold text-[#8E9099] transition hover:text-[#F4F4F0] disabled:opacity-50"
        >
          {isRefreshing ? '生成中...' : '换一个'}
        </button>
      </div>

      {displayMission ? (
        <>
          <h3 className="mt-4 text-[20px] font-black leading-snug tracking-tight text-[#F4F4F0] [overflow-wrap:anywhere]">
            {displayMission.title}
          </h3>
          <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-[#8E9099]">
            {guardScanHeader(displayMission.dramaPrompt, persona)}
          </p>

          {renderRewardLine(
            displayMission.durationMinutes,
            displayMission.rewards,
            displayMission.coins,
          )}

          <button
            type="button"
            data-testid="focus-accept-btn"
            disabled={isRefreshing}
            onClick={onAcceptMission}
            className="mt-5 w-full p-chamfer-sm bg-[#E60012] py-3.5 text-sm font-black tracking-wider text-[#F4F4F0] transition hover:bg-[#E60012]/90 active:translate-y-px disabled:opacity-50"
          >
            接令开干
          </button>
        </>
      ) : (
        <div className="py-6 text-center text-xs text-[#8E9099]">
          正在同步{hasLLMKey ? ' AI ' : '时间感知'}指令...
        </div>
      )}
    </section>
  );
}
