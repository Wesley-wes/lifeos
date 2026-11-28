import { useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  Edit3,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  getRealmInfo,
  PERSONA_META,
  STAT_KEYS,
  STAT_META,
  SYSTEM_CONFIG,
} from '../config/systemConfig';
import type {
  ActiveMission,
  FocusMission,
  LifeOSState,
  VerdictIntent,
} from '../types/system';
import { formatTimeHM } from '../utils/storage';
import { AnimatedNumber } from './AnimatedNumber';
import { FocusMissionCard } from './FocusMissionCard';

interface SystemConsoleProps {
  state: LifeOSState;
  hasLLMKey: boolean;
  isJudging: boolean;
  isRefreshingFocus: boolean;
  aiErrorNotice: string | null;
  onClearAiError: () => void;
  onUpdateNickname: (name: string) => void;
  onOpenSettings: () => void;
  onAcceptFocus: () => void;
  onRefreshFocus: () => void;
  onTogglePause: () => void;
  onAbandonMission: () => void;
  onCompleteMission: () => void;
  onConfessOverdue: () => void;
  onQuickSendExample: (text: string) => Promise<boolean>;
}

const INTENT_TAG: Record<VerdictIntent, { label: string; cls: string }> = {
  CLAIM_DONE: {
    label: '实绩入账',
    cls: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
  CONFESS_DEBUFF: {
    label: '红牌破戒',
    cls: 'border-red-400/45 bg-red-500/15 text-red-300',
  },
  REQUEST_QUEST: {
    label: '紧急派单',
    cls: 'border-amber-400/45 bg-amber-500/15 text-amber-300',
  },
  REDEEM_REWARD: {
    label: '系统报价',
    cls: 'border-purple-400/45 bg-purple-500/15 text-purple-300',
  },
  UPDATE_CONTEXT: {
    label: '记忆校准',
    cls: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-300',
  },
  CHITCHAT: {
    label: '系统回应',
    cls: 'border-slate-600 bg-slate-800 text-slate-300',
  },
};

const EXAMPLE_PROMPTS = [
  '刚调通了电机的 PWM 闭环，折腾了好久',
  '完了又刷了 40 分钟短视频，作业一字没动',
  '忍住没点夜宵，直接准备睡了',
];

/** Tab 1：【⚡ 系统主控】—— 紧凑仪表盘 + 唯一焦点行动卡 + One-Box 裁决动态流 */
export function SystemConsole({
  state,
  hasLLMKey,
  isJudging,
  isRefreshingFocus,
  aiErrorNotice,
  onClearAiError,
  onUpdateNickname,
  onOpenSettings,
  onAcceptFocus,
  onRefreshFocus,
  onTogglePause,
  onAbandonMission,
  onCompleteMission,
  onConfessOverdue,
  onQuickSendExample,
}: SystemConsoleProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(state.nickname);

  const realm = getRealmInfo(state.totalExp);

  const handleSaveName = () => {
    if (draftName.trim()) {
      onUpdateNickname(draftName.trim());
    } else {
      setDraftName(state.nickname);
    }
    setEditingName(false);
  };

  return (
    <div className="space-y-3.5 pb-48">
      {/* 1. 紧凑型 HUD 身份 + 经验 + 五维五格条 */}
      <section className="hud-card relative overflow-hidden rounded-2xl p-3.5">
        <div className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full bg-amber-500/12 blur-2xl" />

        {/* 顶行：昵称、境界、智脑状态 + 金币 */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {editingName ? (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    maxLength={16}
                    autoFocus
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveName();
                    }}
                    className="w-28 rounded-lg border border-cyan-400/60 bg-slate-900 px-2 py-0.5 text-sm font-black text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    className="flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-500 text-slate-950"
                    aria-label="保存昵称"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <h2 className="truncate text-base font-black text-white">
                    {state.nickname}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(state.nickname);
                      setEditingName(true);
                    }}
                    className="rounded p-0.5 text-slate-400 hover:text-cyan-300"
                    aria-label="修改昵称"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                </div>
              )}

              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-200">
                <Crown className="h-2.5 w-2.5 text-amber-400" />
                {realm.fullLabel}
              </span>

              <button
                type="button"
                onClick={onOpenSettings}
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  hasLLMKey
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                }`}
              >
                {hasLLMKey ? '● 智脑在线' : '○ 离线模式(点此接Key)'}
              </button>
            </div>

            {/* 境界经验紧凑条 */}
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-900 ring-1 ring-cyan-500/20">
                <div
                  style={{
                    width: `${Math.min(100, Math.max(2, realm.progressPercent))}%`,
                  }}
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-amber-400 transition-all duration-500"
                />
              </div>
              <span className="shrink-0 font-mono text-[10px] font-bold text-cyan-300">
                {realm.currentLevelExp}/{realm.expNeeded} EXP
              </span>
              <span className="hidden shrink-0 text-[10px] text-slate-400 sm:inline">
                {PERSONA_META[state.settings.persona].badge}
              </span>
            </div>
          </div>

          {/* 右侧紧凑金币框 */}
          <div className="shrink-0 rounded-xl border border-amber-400/35 bg-amber-500/10 px-2.5 py-1.5 text-right">
            <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-amber-300/90">
              <Coins className="h-3 w-3 text-amber-400" />
              <span>金币</span>
            </div>
            <div className="font-mono text-base font-black text-amber-300">
              <AnimatedNumber value={state.coins} />
            </div>
          </div>
        </div>

        {/* 一行五格五维紧凑光条 */}
        <div className="mt-3 grid grid-cols-5 gap-1.5 border-t border-slate-800/80 pt-2.5">
          {STAT_KEYS.map((key) => {
            const meta = STAT_META[key];
            const val = state.stats[key];
            const step = SYSTEM_CONFIG.STAT_BAR_STEP;
            const inTier = val % step;
            const pct = val === 0 ? 0 : Math.max(10, (inTier / step) * 100);

            return (
              <div
                key={key}
                className="rounded-lg border border-slate-800/90 bg-slate-950/75 px-1.5 py-1.5 text-center"
              >
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span style={{ color: meta.colorHex }}>{meta.name}</span>
                  <AnimatedNumber
                    value={val}
                    className="font-mono text-[11px] font-black text-white"
                  />
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full bg-gradient-to-r ${meta.barGradient} transition-all duration-500`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. AI 错误条（仅在配置了 Key 且请求异常时提示，绝不静默吞错） */}
      {aiErrorNotice && (
        <div className="animate-hud-pop flex items-center justify-between gap-2 rounded-xl border border-red-500/45 bg-red-950/35 px-3 py-2 text-xs text-red-200">
          <span className="flex-1">{aiErrorNotice}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded-lg bg-amber-400 px-2 py-1 text-[10px] font-black text-slate-950"
            >
              查接口
            </button>
            <button
              type="button"
              onClick={onClearAiError}
              className="rounded-lg border border-slate-700 px-2 py-1 text-[10px] text-slate-300"
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {/* 3. 首页唯一焦点行动卡（超时抓包 / 进行中 / 当下时间感知推荐） */}
      <FocusMissionCard
        persona={state.settings.persona}
        hasLLMKey={hasLLMKey}
        focusMission={state.focusMission as FocusMission | null}
        activeMission={state.activeMission as ActiveMission | null}
        isRefreshing={isRefreshingFocus}
        onAcceptMission={onAcceptFocus}
        onRefreshMission={onRefreshFocus}
        onTogglePause={onTogglePause}
        onAbandonMission={onAbandonMission}
        onCompleteMission={onCompleteMission}
        onConfessOverdue={onConfessOverdue}
      />

      {/* 4. One-Box 系统裁决动态流 */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5 text-xs font-black text-slate-300">
            <Terminal className="h-3.5 w-3.5 text-cyan-400" />
            <span>系统全托管裁决流</span>
          </div>
          {state.profile.currentMainline && (
            <span className="max-w-[58%] truncate text-[10px] text-amber-300/80">
              主线：{state.profile.currentMainline}
            </span>
          )}
        </div>

        {state.feed.length === 0 ? (
          <div className="hud-card rounded-2xl p-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>不用翻菜单、不用自己打分，直接对下面输入框说人话（点示例秒试）：</span>
            </div>
            <div className="space-y-1.5">
              {EXAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={isJudging}
                  onClick={() => onQuickSendExample(sample)}
                  className="block w-full rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-left text-xs text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200 active:scale-[0.99] disabled:opacity-50"
                >
                  “{sample}”
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {state.feed.slice(0, 12).map((item) => {
              const tag = INTENT_TAG[item.intent];
              return (
                <div
                  key={item.id}
                  className="hud-card rounded-xl p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-amber-100">
                      你：“{item.userText}”
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500">
                      {formatTimeHM(item.timestamp)}
                    </span>
                  </div>

                  <p className="leading-relaxed text-slate-200">
                    <span
                      className={`mr-1.5 inline-block rounded border px-1.5 py-0.2 text-[10px] font-extrabold ${tag.cls}`}
                    >
                      {tag.label}
                    </span>
                    {item.reply}
                  </p>

                  {item.badges.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {item.badges.map((b) => (
                        <span
                          key={b}
                          className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200"
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
