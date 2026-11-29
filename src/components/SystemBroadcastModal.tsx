import { useEffect } from 'react';
import { STAT_KEYS, STAT_META } from '../config/systemConfig';
import type { BroadcastPayload } from '../types/system';

interface SystemBroadcastModalProps {
  payload: BroadcastPayload | null;
  onClose: () => void;
}

/** 屏幕中央 Persona 切屏裁决弹窗（普通结算 / 命运暴击 / 晋升 / 破戒 / 放行 / 序章觉醒） */
export function SystemBroadcastModal({
  payload,
  onClose,
}: SystemBroadcastModalProps) {
  useEffect(() => {
    if (!payload) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [payload, onClose]);

  if (!payload) return null;

  const isCrit = payload.variant === 'crit';
  const isDebuff = payload.variant === 'debuff';
  const isRedeem = payload.variant === 'redeem';
  const isPrologue = payload.variant === 'prologue';

  const leftBorderCls = isCrit
    ? 'border-l-[#FACC15]'
    : isRedeem
      ? 'border-l-[#FACC15]'
      : 'border-l-[#E60012]';

  const tagCls = isCrit
    ? 'bg-[#FACC15] text-[#09090B]'
    : isDebuff || isPrologue
      ? 'bg-[#E60012] text-[#F4F4F0]'
      : 'bg-[#F4F4F0] text-[#09090B]';

  const ctaCls = isCrit
    ? 'bg-[#FACC15] text-[#09090B] hover:bg-[#FACC15]/90'
    : isRedeem
      ? 'bg-[#F4F4F0] text-[#09090B] hover:bg-[#F4F4F0]/90'
      : 'bg-[#E60012] text-[#F4F4F0] hover:bg-[#E60012]/90';

  const ctaText = isCrit
    ? '笑纳双倍天命气运'
    : isDebuff
      ? '知耻后勇 · 立刻止损'
      : isRedeem
        ? '愉快享用奖励'
        : isPrologue
          ? '开启逆袭序章 · 接下首道指令'
          : '收下奖励 · 继续推进';

  const statEntries = payload.statChanges
    ? STAT_KEYS.filter((k) => (payload.statChanges?.[k] ?? 0) !== 0)
    : [];
  const hasCoins = (payload.coinChange ?? 0) !== 0;
  const hasPrologueExp = isPrologue && (payload.expGain ?? 0) > 0;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#09090B]/90 px-4"
    >
      <div
        data-testid="broadcast-modal"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`animate-hud-pop relative max-h-[88dvh] w-full max-w-[420px] overflow-y-auto rounded-none border border-[#23242A] border-l-[4px] bg-[#121317] p-5 sm:p-6 ${leftBorderCls}`}
      >
        {/* 顶部 Persona 斜切标签 + 右侧状态角标 */}
        <div className="flex items-start justify-between gap-3">
          <span
            className={`inline-flex -skew-x-12 px-2.5 py-0.5 font-mono text-[11px] font-black tracking-wider ${tagCls}`}
          >
            <span className="inline-block skew-x-12 [overflow-wrap:anywhere]">
              {payload.badgeText}
            </span>
          </span>

          {isCrit && (
            <span className="shrink-0 border border-[#FACC15] px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wider text-[#FACC15]">
              CRIT ×2
            </span>
          )}

          {isPrologue && (
            <span className="shrink-0 font-mono text-[10px] font-black tracking-[0.2em] text-[#8E9099]">
              PROLOGUE
            </span>
          )}
        </div>

        {/* 标题 */}
        <h3 className="mt-4 text-[20px] font-black leading-snug tracking-tight text-[#F4F4F0] [overflow-wrap:anywhere]">
          {payload.questTitle}
        </h3>

        {/* 无框系统人格裁决台词 */}
        <p
          className={`mt-2.5 text-[13px] leading-relaxed [overflow-wrap:anywhere] ${
            isPrologue ? 'text-[#F4F4F0]/90' : 'text-[#8E9099]'
          }`}
        >
          “{payload.personaLine}”
        </p>

        {/* 记忆沉淀注记 */}
        {payload.newMemoryNote && (
          <div className="mt-3.5 border-l-2 border-[#23242A] py-0.5 pl-3 text-xs leading-relaxed text-[#8E9099] [overflow-wrap:anywhere]">
            <span className="font-bold text-[#F4F4F0]">系统记档</span>
            <span className="mx-1.5 text-[#8E9099]/60">·</span>
            <span>{payload.newMemoryNote}</span>
          </div>
        )}

        {/* 境界晋升区块 */}
        {payload.levelUpInfo && (
          <div className="mt-4 border-l-[3px] border-l-[#FACC15] bg-[#09090B] px-3.5 py-2.5">
            <div className="font-mono text-[10px] font-black tracking-widest text-[#FACC15] uppercase">
              REALM BREAKTHROUGH · 境界晋升
            </div>
            <div className="mt-0.5 text-sm font-black text-[#F4F4F0]">
              荣升【{payload.levelUpInfo.newRealm}】
            </div>
          </div>
        )}

        {/* 纯排版五维属性 / 金币 / 序章经验结算条 */}
        {(statEntries.length > 0 || hasCoins || hasPrologueExp) && (
          <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1.5 border-t border-[#23242A] pt-3 font-mono text-xs">
            {statEntries.map((key) => {
              const delta = payload.statChanges?.[key] ?? 0;
              const positive = delta > 0;
              return (
                <div key={key} className="inline-flex items-baseline gap-1.5">
                  <span className="font-bold text-[#8E9099]">
                    {STAT_META[key].name}
                  </span>
                  <span
                    className={`font-black tabular-nums ${
                      positive
                        ? isCrit
                          ? 'text-[#FACC15]'
                          : 'text-[#F4F4F0]'
                        : 'text-[#E60012]'
                    }`}
                  >
                    {positive ? `+${delta}` : delta}
                  </span>
                </div>
              );
            })}

            {hasCoins && (
              <div className="inline-flex items-baseline gap-1.5">
                <span className="font-bold text-[#8E9099]">金币</span>
                <span
                  className={`font-black tabular-nums ${
                    (payload.coinChange ?? 0) > 0
                      ? 'text-[#FACC15]'
                      : 'text-[#8E9099]'
                  }`}
                >
                  {(payload.coinChange ?? 0) > 0
                    ? `+${payload.coinChange}`
                    : payload.coinChange}
                </span>
              </div>
            )}

            {hasPrologueExp && (
              <div className="inline-flex items-baseline gap-1.5">
                <span className="font-bold text-[#8E9099]">初始经验</span>
                <span className="font-black tabular-nums text-[#FACC15]">
                  {payload.expGain}/100
                </span>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          data-testid="broadcast-confirm-btn"
          onClick={onClose}
          className={`mt-5 w-full p-chamfer-sm py-3.5 text-sm font-black tracking-wider transition active:translate-y-px ${ctaCls}`}
        >
          {ctaText}
        </button>
      </div>
    </div>
  );
}
