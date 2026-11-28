import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coins,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { PERSONA_META, STAT_KEYS, STAT_META } from '../config/systemConfig';
import type {
  ActiveMission,
  FocusMission,
  PersonaType,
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

/** 首页中央唯一焦点行动卡（支持三种形态：🚨超时抓包审讯 | ⏱️倒计时进行中 | ⚡当下时间感知推荐） */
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

  // 形态 1 & 2：存在进行中任务（判断是否触发 🚨 超时抓包）
  if (activeMission) {
    const timing = getMissionTimingStatus(activeMission, nowMs);
    const mission = activeMission.mission;
    const totalSec = Math.max(1, mission.durationMinutes * 60);
    const progressPct = Math.min(
      100,
      Math.max(0, (timing.remainingSeconds / totalSec) * 100),
    );
    const overdueMins = Math.max(1, Math.floor(timing.overdueSeconds / 60));

    // 🚨 状态 1：超时抓包审讯态
    if (timing.isOverdueTrap) {
      return (
        <section className="hud-card-danger relative overflow-hidden rounded-2xl border-red-500/75 p-4 shadow-[0_0_36px_rgba(239,68,68,0.28)]">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="inline-flex animate-pulse items-center gap-1.5 rounded-full border border-red-400/60 bg-red-500/20 px-2.5 py-1 text-xs font-black text-red-200">
              <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
              🚨 系统超时抓包 · 已超时 {overdueMins} 分钟
            </span>
            <button
              type="button"
              onClick={onAbandonMission}
              className="text-[11px] font-semibold text-slate-400 hover:text-slate-200"
            >
              作废重开
            </button>
          </div>

          <h3 className="text-base font-black text-white">
            《{mission.title}》
          </h3>
          <p className="mt-1.5 rounded-xl border border-red-500/30 bg-slate-950/75 p-3 text-xs leading-relaxed text-red-100">
            “这个 {mission.durationMinutes} 分钟任务已经超时 {overdueMins} 分钟了——老实交代：你是早就干完忘了交差，还是又被手机拐跑摸鱼了？”
          </p>

          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onCompleteMission}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 py-3 text-xs font-black text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.3)] transition active:scale-95"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>早干完了，领奖</span>
            </button>

            <button
              type="button"
              onClick={onConfessOverdue}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-red-400/60 bg-red-500/20 py-3 text-xs font-black text-red-100 transition hover:bg-red-500/35 active:scale-95"
            >
              <AlertTriangle className="h-4 w-4 text-red-400" />
              <span>坦白摸鱼(认罚急救)</span>
            </button>
          </div>
        </section>
      );
    }

    // ⏱️ 状态 2：正常倒计时进行态
    return (
      <section className="hud-card-gold relative overflow-hidden rounded-2xl p-4">
        <div className="pointer-events-none absolute inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400/80 to-transparent animate-scan-beam" />

        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-200">
            <Clock className="h-3 w-3 text-amber-300" />
            限时推进中 · {mission.durationMinutes} 分钟
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2 py-1 text-[11px] font-bold text-cyan-200"
            >
              {activeMission.isPaused ? (
                <>
                  <Play className="h-3 w-3 fill-cyan-200" />
                  继续
                </>
              ) : (
                <>
                  <Pause className="h-3 w-3" />
                  暂停
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onAbandonMission}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/80 px-2 py-1 text-[11px] font-semibold text-slate-400 hover:text-slate-200"
            >
              <RotateCcw className="h-3 w-3" />
              放弃
            </button>
          </div>
        </div>

        <h3 className="text-base font-black text-white">《{mission.title}》</h3>
        <p className="mt-1.5 rounded-xl border border-amber-400/25 bg-slate-950/75 p-2.5 text-xs leading-relaxed text-amber-50/90">
          “{PERSONA_META[persona].scanHeader}
          {mission.dramaPrompt}”
        </p>

        {/* 倒计时大钟与进度条 */}
        <div className="my-3 flex items-center justify-between gap-3 rounded-xl border border-cyan-500/25 bg-[#080D18]/90 px-3.5 py-2.5">
          <div className="font-mono text-3xl font-black tracking-wider text-white drop-shadow-[0_0_12px_rgba(6,182,212,0.45)]">
            {formatMMSS(timing.remainingSeconds)}
          </div>
          <div className="flex-1">
            <div className="mb-1 flex justify-end text-[11px] font-semibold text-slate-400">
              {timing.remainingSeconds === 0
                ? '时间到！完成可交差'
                : activeMission.isPaused
                  ? '已暂停'
                  : '心流倒计时'}
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
              <div
                style={{ width: `${progressPct}%` }}
                className={`h-full rounded-full transition-all duration-300 ${
                  timing.remainingSeconds <= 30
                    ? 'bg-gradient-to-r from-red-500 to-amber-400'
                    : 'bg-gradient-to-r from-cyan-500 to-amber-400'
                }`}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {STAT_KEYS.map((k) => {
              const v = mission.rewards[k];
              if (!v || v <= 0) return null;
              return (
                <span
                  key={k}
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${STAT_META[k].badgeClass}`}
                >
                  {STAT_META[k].name} +{v}
                </span>
              );
            })}
            <span className="inline-flex items-center gap-0.5 rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
              <Coins className="h-2.5 w-2.5" />+{mission.coins}
            </span>
          </div>

          <button
            type="button"
            onClick={onCompleteMission}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 via-cyan-400 to-amber-300 px-4 py-2.5 text-xs font-black text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.4)] transition active:scale-95"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>干完了 · 领奖</span>
          </button>
        </div>
      </section>
    );
  }

  // ⚡ 状态 3：当下时间感知推荐唯一焦点卡
  const timeCtx = getCurrentTimeSlot();
  const displayMission = focusMission;

  return (
    <section className="hud-card relative overflow-hidden rounded-2xl border-cyan-400/35 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-cyan-200">
          <Sparkles className="h-3 w-3 text-cyan-300" />
          当前系统指派 · {displayMission?.timeTag || `${timeCtx.label} · ${timeCtx.clockText}`}
        </span>

        <span className="text-[11px] font-semibold text-slate-400">
          {displayMission?.isAiGenerated ? 'AI 定制' : '时间感知'}
        </span>
      </div>

      {displayMission ? (
        <>
          <h3 className="text-base font-black text-white">
            《{displayMission.title}》
          </h3>
          <p className="mt-1.5 rounded-xl border border-slate-800 bg-slate-950/75 p-2.5 text-xs leading-relaxed text-slate-200">
            “{displayMission.dramaPrompt}”
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
              ⏱ {displayMission.durationMinutes}m
            </span>
            {STAT_KEYS.map((k) => {
              const v = displayMission.rewards[k];
              if (!v || v <= 0) return null;
              return (
                <span
                  key={k}
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${STAT_META[k].badgeClass}`}
                >
                  {STAT_META[k].name} +{v}
                </span>
              );
            })}
            <span className="inline-flex items-center gap-0.5 rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
              <Coins className="h-2.5 w-2.5" />+{displayMission.coins}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={isRefreshing}
              onClick={onRefreshMission}
              className="col-span-1 flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-900/90 py-2.5 text-xs font-bold text-slate-200 transition hover:border-cyan-400/50 disabled:opacity-50"
            >
              {isRefreshing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>{isRefreshing ? '生成中' : '换一个'}</span>
            </button>

            <button
              type="button"
              disabled={isRefreshing}
              onClick={onAcceptMission}
              className="group relative col-span-2 flex items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-cyan-400 py-2.5 text-xs font-black text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.35)] transition active:scale-[0.98] disabled:opacity-50"
            >
              <span className="pointer-events-none absolute inset-y-0 w-16 bg-white/35 animate-shimmer-sweep" />
              <Zap className="h-4 w-4 fill-slate-950" />
              <span>接令开干（启动倒计时）</span>
            </button>
          </div>
        </>
      ) : (
        <div className="py-4 text-center text-xs text-slate-400">
          正在同步{hasLLMKey ? ' AI ' : '时间感知'}指令...
        </div>
      )}
    </section>
  );
}
