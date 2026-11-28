import {
  AlertTriangle,
  Brain,
  Coins,
  Crown,
  Gift,
  Sparkles,
  Zap,
} from 'lucide-react';
import { STAT_KEYS, STAT_META } from '../config/systemConfig';
import type { BroadcastPayload } from '../types/system';

interface SystemBroadcastModalProps {
  payload: BroadcastPayload | null;
  onClose: () => void;
}

/** 屏幕中央短剧系统播报弹窗（单次裁决直出：普通结算 / ⚡命运暴击 / 👑晋升 / ⚠️破戒 / 🎉放行） */
export function SystemBroadcastModal({
  payload,
  onClose,
}: SystemBroadcastModalProps) {
  if (!payload) return null;

  const isCrit = payload.variant === 'crit';
  const isDebuff = payload.variant === 'debuff';
  const isRedeem = payload.variant === 'redeem';

  const containerStyle = isCrit
    ? 'border-amber-400/80 bg-gradient-to-b from-[#2E2008]/95 via-[#141726]/98 to-[#0B0F19] shadow-[0_0_55px_rgba(245,158,11,0.42)]'
    : isDebuff
      ? 'border-red-500/75 bg-gradient-to-b from-[#2F0D14]/95 via-[#15121D]/98 to-[#0B0F19] shadow-[0_0_50px_rgba(239,68,68,0.38)]'
      : isRedeem
        ? 'border-amber-400/65 bg-gradient-to-b from-[#261D0D]/95 via-[#121829]/98 to-[#0B0F19] shadow-[0_0_45px_rgba(245,158,11,0.3)]'
        : 'border-cyan-400/65 bg-gradient-to-b from-[#0E2433]/95 via-[#0F1628]/98 to-[#0B0F19] shadow-[0_0_45px_rgba(6,182,212,0.32)]';

  const statEntries = payload.statChanges
    ? STAT_KEYS.filter((k) => (payload.statChanges?.[k] ?? 0) !== 0)
    : [];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/75 px-5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-hud-pop relative w-full max-w-[400px] overflow-hidden rounded-2xl border p-5 ${containerStyle}`}
      >
        {isCrit && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 via-yellow-200 to-amber-500" />
        )}

        {/* 顶部徽章 */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold tracking-wide ${
              isCrit
                ? 'border-amber-300/60 bg-amber-400/20 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                : isDebuff
                  ? 'border-red-400/50 bg-red-500/20 text-red-200'
                  : isRedeem
                    ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                    : 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
            }`}
          >
            {isCrit ? (
              <Zap className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
            ) : isDebuff ? (
              <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
            ) : isRedeem ? (
              <Gift className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
            )}
            {payload.badgeText}
          </span>

          {isCrit && (
            <span className="rounded-md bg-gradient-to-r from-amber-400 to-yellow-300 px-2 py-0.5 text-xs font-black text-slate-950 shadow">
              CRIT ×2
            </span>
          )}
        </div>

        <h3 className="mb-2 text-lg font-black text-white">{payload.questTitle}</h3>

        <div
          className={`mb-3.5 rounded-xl border p-3 text-xs leading-relaxed ${
            isCrit
              ? 'border-amber-400/30 bg-amber-950/30 text-amber-100'
              : isDebuff
                ? 'border-red-500/30 bg-red-950/30 text-red-100'
                : 'border-slate-700/70 bg-slate-900/70 text-slate-200'
          }`}
        >
          <p>“{payload.personaLine}”</p>
        </div>

        {payload.newMemoryNote && (
          <div className="mb-3.5 flex items-start gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/10 p-2.5 text-xs text-cyan-100">
            <Brain className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
            <div>
              <span className="font-extrabold text-cyan-300">系统已记住：</span>
              <span className="ml-1 text-slate-200">{payload.newMemoryNote}</span>
            </div>
          </div>
        )}

        {payload.levelUpInfo && (
          <div className="mb-4 flex items-center gap-3 rounded-xl border border-amber-300/60 bg-gradient-to-r from-amber-500/25 via-yellow-500/20 to-cyan-500/20 p-3 shadow-[0_0_24px_rgba(245,158,11,0.28)]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/25 text-amber-300">
              <Crown className="h-6 w-6" />
            </div>
            <div>
              <div className="text-[11px] font-bold tracking-wider text-amber-300 uppercase">
                REALM BREAKTHROUGH · 境界晋升！
              </div>
              <div className="text-sm font-black text-white">
                荣升【{payload.levelUpInfo.newRealm}】
              </div>
            </div>
          </div>
        )}

        {(statEntries.length > 0 || (payload.coinChange ?? 0) !== 0) && (
          <div className="mb-5 flex flex-wrap gap-2">
            {statEntries.map((key) => {
              const delta = payload.statChanges?.[key] ?? 0;
              const meta = STAT_META[key];
              const positive = delta > 0;
              return (
                <div
                  key={key}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                    positive
                      ? isCrit
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                        : meta.badgeClass
                      : 'border-red-500/45 bg-red-500/15 text-red-300'
                  }`}
                >
                  <span>{meta.name}</span>
                  <span className="text-sm font-black">
                    {positive ? `+${delta}` : delta}
                  </span>
                </div>
              );
            })}

            {(payload.coinChange ?? 0) !== 0 && (
              <div
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                  (payload.coinChange ?? 0) > 0
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                    : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                }`}
              >
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                <span>金币</span>
                <span className="text-sm font-black">
                  {(payload.coinChange ?? 0) > 0
                    ? `+${payload.coinChange}`
                    : payload.coinChange}
                </span>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className={`w-full rounded-xl py-3 text-sm font-black tracking-wide transition active:scale-[0.98] ${
            isCrit
              ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.45)]'
              : isDebuff
                ? 'bg-gradient-to-r from-red-600 to-rose-500 text-white shadow-[0_0_18px_rgba(239,68,68,0.35)]'
                : isRedeem
                  ? 'bg-gradient-to-r from-amber-500 to-cyan-400 text-slate-950'
                  : 'bg-gradient-to-r from-cyan-500 to-sky-400 text-slate-950 shadow-[0_0_18px_rgba(6,182,212,0.35)]'
          }`}
        >
          {isCrit
            ? '⚡ 笑纳双倍天命气运'
            : isDebuff
              ? '知耻后勇 · 立刻止损'
              : isRedeem
                ? '愉快享用奖励'
                : '收下奖励 · 继续推进'}
        </button>
      </div>
    </div>
  );
}
