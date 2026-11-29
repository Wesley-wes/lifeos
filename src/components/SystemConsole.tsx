import { useState } from 'react';
import { Check, Edit3 } from 'lucide-react';
import { getRealmInfo, STAT_KEYS, STAT_META } from '../config/systemConfig';
import type {
  ActiveMission,
  FocusMission,
  LifeOSState,
  VerdictIntent,
} from '../types/system';
import { AnimatedNumber } from './AnimatedNumber';
import { FocusMissionCard } from './FocusMissionCard';
import { TutorialQuestBanner } from './TutorialQuestBanner';

interface SystemConsoleProps {
  state: LifeOSState;
  hasLLMKey: boolean;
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
  onSkipTutorial: () => void;
}

const INTENT_STYLE: Record<
  VerdictIntent,
  { label: string; borderCls: string }
> = {
  CLAIM_DONE: { label: '实绩入账', borderCls: 'border-l-[#FACC15]' },
  CONFESS_DEBUFF: { label: '红牌破戒', borderCls: 'border-l-[#E60012]' },
  REQUEST_QUEST: { label: '紧急派单', borderCls: 'border-l-[#E60012]' },
  REDEEM_REWARD: { label: '系统报价', borderCls: 'border-l-[#FACC15]' },
  UPDATE_CONTEXT: { label: '记忆校准', borderCls: 'border-l-[#F4F4F0]' },
  CHITCHAT: { label: '系统回应', borderCls: 'border-l-[#8E9099]' },
};

/** Tab 1：【系统主控】—— Persona 杂志级 3 层极简呼吸编排 */
export function SystemConsole({
  state,
  hasLLMKey,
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
  onSkipTutorial,
}: SystemConsoleProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(state.nickname);

  const realm = getRealmInfo(state.totalExp);
  const latestFeed = state.feed.slice(0, 2);

  const handleSaveName = () => {
    if (draftName.trim()) {
      onUpdateNickname(draftName.trim());
    } else {
      setDraftName(state.nickname);
    }
    setEditingName(false);
  };

  return (
    <div className="space-y-5 pb-24">
      {/* 1. 顶部无框状态区（直接排版在画布上，纯字号与留白建立层级） */}
      <section className="space-y-3 py-2">
        {/* 第一行：昵称 + 纯文字境界 | 右侧大号纯金数字 */}
        <div className="flex items-baseline justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
            {editingName ? (
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <input
                  type="text"
                  maxLength={16}
                  autoFocus
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveName();
                    if (e.key === 'Escape') {
                      setDraftName(state.nickname);
                      setEditingName(false);
                    }
                  }}
                  className="min-w-0 w-full max-w-36 border-b-2 border-[#F4F4F0] bg-transparent py-0.5 text-[22px] font-black leading-tight text-[#F4F4F0] outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveName}
                  aria-label="保存昵称"
                  className="flex h-6 w-6 shrink-0 items-center justify-center text-[#E60012] transition hover:text-[#F4F4F0]"
                >
                  <Check className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDraftName(state.nickname);
                  setEditingName(true);
                }}
                aria-label="修改昵称"
                className="group flex min-w-0 items-baseline gap-1.5 text-left"
              >
                <h2 className="truncate text-[22px] font-black leading-tight tracking-tight text-[#F4F4F0]">
                  {state.nickname}
                </h2>
                <Edit3 className="h-3 w-3 shrink-0 text-[#8E9099] opacity-70 transition group-hover:text-[#F4F4F0]" />
              </button>
            )}

            {!editingName && (
              <span className="min-w-0 truncate text-xs font-medium text-[#8E9099]">
                Lv.{realm.level} {realm.title}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-baseline gap-0.5">
            <AnimatedNumber
              value={state.coins}
              className="font-mono text-2xl font-black leading-none tracking-tight text-[#FACC15]"
            />
            <span className="font-mono text-[11px] font-bold text-[#8E9099]">
              G
            </span>
          </div>
        </div>

        {/* 第二行：通栏 2px 极细经验线 + 右侧极细数值 */}
        <div className="flex items-center gap-3">
          <div className="h-[2px] flex-1 bg-[#23242A]">
            <div
              style={{
                width: `${Math.min(100, Math.max(2, realm.progressPercent))}%`,
              }}
              className="h-full bg-[#E60012] transition-all duration-300"
            />
          </div>
          <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-[#8E9099]">
            {realm.currentLevelExp}/{realm.expNeeded}
          </span>
        </div>

        {/* 第三行：无边框 5 列中文五维条（全员统一 2px 阶位进度细线） */}
        <div className="grid grid-cols-5 gap-2 pt-1">
          {STAT_KEYS.map((key) => {
            const meta = STAT_META[key];
            const val = state.stats[key];
            const isPrimary = key === state.profile.narrative.primaryAffinity;
            const tierPct = val <= 0 ? 0 : val % 100 === 0 ? 100 : val % 100;

            return (
              <div
                key={key}
                data-testid={`stat-card-${key}`}
                className="flex flex-col items-center py-0.5 text-center"
              >
                <span
                  className={`whitespace-nowrap text-[11px] font-bold tracking-wider ${
                    isPrimary ? 'text-[#E60012]' : 'text-[#8E9099]'
                  }`}
                >
                  {meta.name}
                  {isPrimary && '·主'}
                </span>
                <AnimatedNumber
                  value={val}
                  className="mt-1 font-mono text-[15px] font-bold leading-none tabular-nums text-[#F4F4F0]"
                />
                <div className="mt-1.5 h-[2px] w-full bg-[#23242A]">
                  <div
                    style={{ width: `${tierPct}%` }}
                    className={`h-full transition-all duration-300 ${
                      isPrimary ? 'bg-[#E60012]' : 'bg-[#F4F4F0]'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. 中央焦点层：单行引导条 + 唯一焦点行动卡 */}
      <div className="space-y-2.5">
        <TutorialQuestBanner
          tutorial={state.tutorial}
          onSkipTutorial={onSkipTutorial}
        />

        {aiErrorNotice && (
          <div className="flex items-center justify-between gap-2 border-l-2 border-[#E60012] bg-[#121317] px-3 py-2 text-xs text-[#F4F4F0]">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              {aiErrorNotice}
            </span>
            <div className="flex shrink-0 items-center gap-3 text-[11px] font-bold">
              <button
                type="button"
                onClick={onOpenSettings}
                className="whitespace-nowrap text-[#FACC15] transition hover:underline"
              >
                查接口
              </button>
              <button
                type="button"
                onClick={onClearAiError}
                className="whitespace-nowrap text-[#8E9099] transition hover:text-[#F4F4F0]"
              >
                关闭
              </button>
            </div>
          </div>
        )}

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
      </div>

      {/* 3. 下方最新系统裁决（极克制：无外框，仅展示最新 1–2 条，空流时完全留白） */}
      {latestFeed.length > 0 && (
        <section className="space-y-3 pt-1">
          {latestFeed.map((item) => {
            const style = INTENT_STYLE[item.intent];
            const summaryLine =
              item.badges.length > 0
                ? `${style.label} · ${item.badges.join(' · ')}`
                : style.label;

            return (
              <div
                key={item.id}
                className={`space-y-1 border-l-2 ${style.borderCls} pl-3 py-0.5`}
              >
                <p className="truncate text-[11px] text-[#8E9099]/70">
                  “{item.userText}”
                </p>
                <p className="text-xs leading-relaxed text-[#F4F4F0] [overflow-wrap:anywhere]">
                  {item.reply}
                </p>
                <p className="font-mono text-[11px] text-[#8E9099]">
                  {summaryLine}
                </p>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
