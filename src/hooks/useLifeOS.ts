import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ORIGIN_ARCHETYPES,
  buildNarrativeFromBindPayload,
  buildOfflineOnboardingGenesis,
  computeInitialStatsFromAffinity,
  getOriginExamplePrompts,
} from '../config/narrativeConfig';
import {
  getRealmInfo,
  pickPersonaLine,
  STAT_KEYS,
  STAT_META,
  SYSTEM_CONFIG,
} from '../config/systemConfig';
import {
  advanceTutorialState,
  createCompletedTutorialState,
  createInitialTutorialState,
} from '../config/tutorialConfig';
import type {
  ActiveMission,
  BindSystemPayload,
  BroadcastPayload,
  FeedEntry,
  FloatingTextItem,
  FocusMission,
  GrowthLogEntry,
  HostMemoryItem,
  HostProfile,
  LifeOSState,
  LLMConfig,
  PersonaType,
  ShopReward,
  StatDelta,
  SystemVerdict,
} from '../types/system';
import {
  generateFocusMissionWithAI,
  generateOnboardingGenesisWithAI,
  judgeUserInputWithAI,
} from '../utils/aiDirector';
import { isLLMConfigured, loadLLMConfig, saveLLMConfig } from '../utils/llm';
import {
  buildOfflineOverdueReply,
  judgeUserInputOffline,
} from '../utils/offlineRouter';
import {
  playCoinRedeemSound,
  playCritSound,
  playLevelUpSound,
  playScanSound,
  playSystemDing,
  playWarningSound,
} from '../utils/sound';
import {
  createInitialState,
  exportStateAsJson,
  getLocalDateKey,
  loadStateFromStorage,
  sanitizeState,
  saveStateToStorage,
} from '../utils/storage';
import {
  getMissionTimingStatus,
  pickOfflineFocusMission,
} from '../utils/timeContext';

/** 清洗绑定与个人设定字段，剔除占位符与异常令牌 */
function cleanBindText(raw: string | undefined, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\$\{[^}]*\}/g, '')
    .replace(/\b(undefined|null|NaN)\b/gi, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

let uidSeq = 0;

/** 生成简短唯一 ID */
function uid(prefix = 'id'): string {
  uidSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidSeq.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** 合并新记忆到长期记忆库（自动去重并限制上限） */
function mergeMemories(
  existing: HostMemoryItem[],
  incomingTexts: string[],
  source: 'ai' | 'manual' = 'ai',
): { list: HostMemoryItem[]; added: string[] } {
  const added: string[] = [];
  const next = [...existing];

  for (const raw of incomingTexts) {
    const clean = raw.trim();
    if (!clean) continue;
    const duplicate = next.some(
      (m) =>
        m.content === clean ||
        m.content.includes(clean) ||
        clean.includes(m.content),
    );
    if (!duplicate) {
      next.unshift({
        id: uid('mem'),
        content: clean,
        source,
        createdAt: Date.now(),
      });
      added.push(clean);
    }
  }

  return {
    list: next.slice(0, SYSTEM_CONFIG.MAX_MEMORIES),
    added,
  };
}

/** 将省略 ID 的任务模板实例化为完整 FocusMission 并激活倒计时 */
function createActiveFromTemplate(
  tpl: Omit<FocusMission, 'id'>,
  isAi = false,
): { mission: FocusMission; active: ActiveMission } {
  const mission: FocusMission = {
    ...tpl,
    id: uid('fm'),
    isAiGenerated: tpl.isAiGenerated ?? isAi,
  };
  const now = Date.now();
  const totalSec = Math.max(1, mission.durationMinutes) * 60;
  return {
    mission,
    active: {
      mission,
      startedAt: now,
      targetEndTime: now + totalSec * 1000,
      remainingSeconds: totalSec,
      isPaused: false,
    },
  };
}

/** 若启动或导入恢复时停留在第 3 步播报核验但无瞬态弹窗，自动平滑推进至第 4 步避免卡死 */
function reconcileTutorialWithoutBroadcast(state: LifeOSState): LifeOSState {
  if (
    state.tutorial.status === 'in_progress' &&
    state.tutorial.currentStep === 'INSPECT_GROWTH_FEEDBACK'
  ) {
    return {
      ...state,
      tutorial: advanceTutorialState(state.tutorial, 'GROWTH_DISMISSED'),
    };
  }
  return state;
}

/** 《逆袭系统 · LifeOS》核心全托管状态机 Hook */
export function useLifeOS() {
  const [state, setState] = useState<LifeOSState>(() => {
    const loaded = reconcileTutorialWithoutBroadcast(loadStateFromStorage());
    if (!loaded.focusMission) {
      return {
        ...loaded,
        focusMission: pickOfflineFocusMission(loaded),
      };
    }
    return loaded;
  });

  const [llmConfig, setLlmConfigState] = useState<LLMConfig>(() => loadLLMConfig());
  const [broadcast, setBroadcast] = useState<BroadcastPayload | null>(null);
  const [floatingItems, setFloatingItems] = useState<FloatingTextItem[]>([]);

  // 异步状态与错题提示
  const [isJudging, setIsJudging] = useState(false);
  const [isRefreshingFocus, setIsRefreshingFocus] = useState(false);
  const [aiErrorNotice, setAiErrorNotice] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const llmConfigRef = useRef(llmConfig);
  llmConfigRef.current = llmConfig;

  const broadcastRef = useRef<BroadcastPayload | null>(broadcast);
  broadcastRef.current = broadcast;

  const isJudgingRef = useRef(false);
  const isRefreshingFocusRef = useRef(false);
  const isBindingRef = useRef(false);
  const isRedeemingRef = useRef(false);
  const isConfessingRef = useRef(false);
  const mutationEpochRef = useRef(0);

  // 主存档实时持久化到 localStorage
  useEffect(() => {
    saveStateToStorage(state);
  }, [state]);

  const updateLLMConfig = useCallback((nextCfg: LLMConfig) => {
    setLlmConfigState(nextCfg);
    saveLLMConfig(nextCfg);
  }, []);

  const clearAiError = useCallback(() => setAiErrorNotice(null), []);

  /** 触发屏幕上方上浮飘字特效 */
  const spawnFloatingTexts = useCallback((items: Omit<FloatingTextItem, 'id'>[]) => {
    const stamped: FloatingTextItem[] = items.map((item) => ({
      ...item,
      id: uid('flt'),
    }));
    setFloatingItems((prev) => [...prev, ...stamped]);

    setTimeout(() => {
      const ids = new Set(stamped.map((i) => i.id));
      setFloatingItems((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 1650);
  }, []);

  /** 正向收益通用结算函数（含 15% 命运暴击翻倍、跨级突破、音效、飘字、弹窗、日志） */
  const settlePositiveOutcome = useCallback(
    (
      baseState: LifeOSState,
      params: {
        title: string;
        logType: 'quest' | 'sudden' | 'demon';
        baseRewards: StatDelta;
        baseCoins: number;
        customReply?: string;
        newMemoryNote?: string;
        extraProfilePatch?: Partial<
          Pick<
            HostProfile,
            'identity' | 'currentMainline' | 'weaknesses' | 'energyRhythm'
          >
        >;
        extraMemories?: string[];
        clearActive?: boolean;
        nextFocusMission?: FocusMission | null;
        feedUserText?: string;
        isAiVerdict?: boolean;
      },
    ): { nextState: LifeOSState; badges: string[] } => {
      const isCrit = Math.random() < SYSTEM_CONFIG.CRIT_RATE;
      const multiplier = isCrit ? SYSTEM_CONFIG.CRIT_MULTIPLIER : 1;

      const finalRewards: StatDelta = {};
      let expGain = 0;
      const badges: string[] = [];

      if (isCrit) badges.push('命运暴击×2');

      for (const key of STAT_KEYS) {
        const delta = params.baseRewards[key] ?? 0;
        if (delta > 0) {
          const boosted = delta * multiplier;
          finalRewards[key] = boosted;
          expGain += boosted;
          badges.push(`${STAT_META[key].name} +${boosted}`);
        }
      }
      const finalCoins = Math.max(0, params.baseCoins * multiplier);
      if (finalCoins > 0) {
        badges.push(`金币 +${finalCoins}`);
      }

      const oldRealm = getRealmInfo(baseState.totalExp);
      const nextTotalExp = baseState.totalExp + expGain;
      const newRealm = getRealmInfo(nextTotalExp);
      const didLevelUp = newRealm.level > oldRealm.level;

      if (didLevelUp) {
        badges.push(`晋升 ${newRealm.fullLabel}`);
        playLevelUpSound(baseState.settings.soundEnabled);
      } else if (isCrit) {
        playCritSound(baseState.settings.soundEnabled);
      } else {
        playSystemDing(baseState.settings.soundEnabled);
      }

      const floats: Omit<FloatingTextItem, 'id'>[] = [];
      if (isCrit) {
        floats.push({
          text: '命运暴击 ×2',
          color: '#FACC15',
          offsetX: 0,
          delayMs: 0,
        });
      }
      let idx = 0;
      for (const key of STAT_KEYS) {
        const val = finalRewards[key];
        if (val && val > 0) {
          floats.push({
            text: `${STAT_META[key].name} +${val}`,
            color: isCrit ? '#FACC15' : '#F4F4F0',
            offsetX: ((idx % 3) - 1) * 34,
            delayMs: (isCrit ? 110 : 0) + idx * 95,
          });
          idx++;
        }
      }
      if (finalCoins > 0) {
        floats.push({
          text: `金币 +${finalCoins}`,
          color: '#FACC15',
          offsetX: 20,
          delayMs: (isCrit ? 110 : 0) + idx * 95,
        });
      }
      spawnFloatingTexts(floats);

      const now = Date.now();
      const todayKey = getLocalDateKey(now);

      const nextStats = { ...baseState.stats };
      for (const key of STAT_KEYS) {
        const add = finalRewards[key] ?? 0;
        nextStats[key] = Math.max(0, nextStats[key] + add);
      }

      // 合并画像与新记忆
      let nextProfile = { ...baseState.profile };
      if (params.extraProfilePatch) {
        nextProfile = {
          ...nextProfile,
          ...params.extraProfilePatch,
          updatedAt: now,
        };
        badges.push('更新隐藏画像');
      }
      let addedMemNote = params.newMemoryNote;
      if (params.extraMemories && params.extraMemories.length > 0) {
        const merged = mergeMemories(nextProfile.memories, params.extraMemories, 'ai');
        if (merged.added.length > 0) {
          nextProfile = {
            ...nextProfile,
            memories: merged.list,
            updatedAt: now,
          };
          addedMemNote = addedMemNote ?? merged.added[0];
          badges.push('记住规律');
        }
      }

      const newLogEntries: GrowthLogEntry[] = [];
      if (didLevelUp) {
        newLogEntries.push({
          id: uid('log'),
          timestamp: now + 1,
          dateKey: todayKey,
          type: 'levelup',
          title: `境界突破！晋升【${newRealm.fullLabel}】`,
          newLevel: newRealm.level,
          newRealm: newRealm.fullLabel,
        });
      }
      newLogEntries.push({
        id: uid('log'),
        timestamp: now,
        dateKey: todayKey,
        type: params.logType,
        title: params.title,
        statChanges: finalRewards,
        coinChange: finalCoins,
        isCrit,
      });

      const replyLine =
        params.customReply ||
        pickPersonaLine(baseState.settings.persona, isCrit ? 'crit' : 'normal');

      const nextFeed = params.feedUserText
        ? [
            {
              id: uid('fd'),
              timestamp: now,
              userText: params.feedUserText,
              intent: 'CLAIM_DONE' as const,
              reply: replyLine,
              badges,
              isAi: Boolean(params.isAiVerdict),
            },
            ...baseState.feed,
          ].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES)
        : baseState.feed;

      const nextState: LifeOSState = {
        ...baseState,
        profile: nextProfile,
        stats: nextStats,
        totalExp: nextTotalExp,
        coins: baseState.coins + finalCoins,
        activeMission: params.clearActive ? null : baseState.activeMission,
        focusMission:
          params.nextFocusMission !== undefined
            ? params.nextFocusMission
            : baseState.focusMission,
        feed: nextFeed,
        logs: [...newLogEntries, ...baseState.logs].slice(
          0,
          SYSTEM_CONFIG.MAX_LOG_ENTRIES,
        ),
      };

      const bcPayload: BroadcastPayload = {
        id: uid('bc'),
        variant: isCrit ? 'crit' : 'normal',
        badgeText: isCrit
          ? '触发命运暴击（收益翻倍）'
          : params.logType === 'demon'
            ? '成功反杀心魔'
            : params.logType === 'sudden'
              ? '限时行动结算完成'
              : '系统实绩核验入账',
        questTitle: params.title,
        personaLine: replyLine,
        newMemoryNote: addedMemNote,
        statChanges: finalRewards,
        coinChange: finalCoins,
        expGain,
        levelUpInfo: didLevelUp
          ? {
              oldLevel: oldRealm.level,
              newLevel: newRealm.level,
              newRealm: newRealm.fullLabel,
            }
          : undefined,
      };
      broadcastRef.current = bcPayload;
      setBroadcast(bcPayload);

      return { nextState, badges };
    },
    [spawnFloatingTexts],
  );

  /** 执行系统裁决结果（One-Box AI 或本地路由统一落地执行） */
  const applyVerdict = useCallback(
    (userText: string, verdict: SystemVerdict, isAi: boolean) => {
      const prev = stateRef.current;
      const now = Date.now();
      const todayKey = getLocalDateKey(now);

      // 1. 先处理“成果汇报 / 反杀心魔”结算（会打开中央播报弹窗）
      if (verdict.intent === 'CLAIM_DONE') {
        const primaryAffinity =
          prev.profile.narrative?.primaryAffinity ?? 'INT';
        const { nextState } = settlePositiveOutcome(prev, {
          title: verdict.actionTitle || userText.slice(0, 24),
          logType: verdict.isDemonSlay ? 'demon' : 'quest',
          baseRewards: verdict.statDelta ?? { [primaryAffinity]: 6, WIL: 3 },
          baseCoins: verdict.coins ?? 16,
          customReply: verdict.reply,
          extraProfilePatch: verdict.profilePatch,
          extraMemories: verdict.newMemories,
          feedUserText: userText,
          isAiVerdict: isAi,
        });
        const progressedState: LifeOSState = {
          ...nextState,
          tutorial: advanceTutorialState(
            nextState.tutorial,
            'ONEBOX_JUDGED_WITH_BROADCAST',
          ),
        };
        stateRef.current = progressedState;
        setState(progressedState);
        return;
      }

      // 通用画像 + 记忆合并逻辑（适用于其他 5 种意图）
      const badges: string[] = [];
      let nextProfile = { ...prev.profile };
      if (verdict.profilePatch) {
        nextProfile = {
          ...nextProfile,
          ...verdict.profilePatch,
          updatedAt: now,
        };
        badges.push('已更新隐藏主线');
      }

      let addedMemoryNote: string | undefined;
      if (verdict.newMemories && verdict.newMemories.length > 0) {
        const merged = mergeMemories(nextProfile.memories, verdict.newMemories, 'ai');
        if (merged.added.length > 0) {
          nextProfile = {
            ...nextProfile,
            memories: merged.list,
            updatedAt: now,
          };
          addedMemoryNote = merged.added[0];
          badges.push(`沉淀 ${merged.added.length} 条记忆`);
        }
      }

      // 2. 破戒扣分 + 立刻拉起急救任务（会打开中央播报弹窗）
      if (verdict.intent === 'CONFESS_DEBUFF') {
        playWarningSound(prev.settings.soundEnabled);
        const debuffDelta = verdict.statDelta ?? { WIL: -5 };
        const nextStats = { ...prev.stats };
        let actualExpLost = 0;

        const floats: Omit<FloatingTextItem, 'id'>[] = [];
        let idx = 0;
        for (const key of STAT_KEYS) {
          const val = debuffDelta[key] ?? 0;
          if (val < 0) {
            const before = nextStats[key];
            const after = Math.max(0, before + val);
            actualExpLost += before - after;
            nextStats[key] = after;
            badges.push(`${STAT_META[key].name} ${val}`);
            floats.push({
              text: `${STAT_META[key].name} ${val}`,
              color: '#E60012',
              offsetX: ((idx % 2) - 0.5) * 44,
              delayMs: idx * 100,
            });
            idx++;
          }
        }
        spawnFloatingTexts(floats);

        const rescueTemplate =
          verdict.assignedMission ??
          pickOfflineFocusMission(prev, {
            excludeTitle: prev.focusMission?.title,
            poolOverride: 'rescue',
          });
        const created = createActiveFromTemplate(
          rescueTemplate,
          Boolean(verdict.assignedMission && isAi),
        );
        badges.push(`已拉起 ${created.mission.durationMinutes}m 急救`);

        const debuffLog: GrowthLogEntry = {
          id: uid('log'),
          timestamp: now,
          dateKey: todayKey,
          type: 'debuff',
          title: `破戒认罚：${verdict.actionTitle || userText.slice(0, 22)}`,
          statChanges: debuffDelta,
        };

        const feedEntry: FeedEntry = {
          id: uid('fd'),
          timestamp: now,
          userText,
          intent: verdict.intent,
          reply: verdict.reply,
          badges,
          isAi,
        };

        const nextState: LifeOSState = {
          ...prev,
          profile: nextProfile,
          stats: nextStats,
          totalExp: Math.max(0, prev.totalExp - actualExpLost),
          activeMission: created.active,
          focusMission: created.mission,
          feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
          logs: [debuffLog, ...prev.logs].slice(0, SYSTEM_CONFIG.MAX_LOG_ENTRIES),
          tutorial: advanceTutorialState(
            prev.tutorial,
            'ONEBOX_JUDGED_WITH_BROADCAST',
          ),
        };
        stateRef.current = nextState;
        setState(nextState);

        const bcPayload: BroadcastPayload = {
          id: uid('bc'),
          variant: 'debuff',
          badgeText: '警报 · 检测到失控破戒',
          questTitle: verdict.actionTitle || '破戒扣分记录',
          personaLine: verdict.reply,
          newMemoryNote: addedMemoryNote,
          statChanges: debuffDelta,
        };
        broadcastRef.current = bcPayload;
        setBroadcast(bcPayload);
        return;
      }

      // 3. 请求派单（急救 / 卡壳 / 空档） -> 立即激活倒计时任务（无中央播报弹窗）
      if (verdict.intent === 'REQUEST_QUEST') {
        playScanSound(prev.settings.soundEnabled);
        const tpl =
          verdict.assignedMission ??
          pickOfflineFocusMission(prev, {
            excludeTitle: prev.focusMission?.title,
            poolOverride: 'rescue',
          });
        const created = createActiveFromTemplate(tpl, isAi);
        badges.push(`已启动 ${created.mission.durationMinutes}m 任务`);

        const feedEntry: FeedEntry = {
          id: uid('fd'),
          timestamp: now,
          userText,
          intent: verdict.intent,
          reply: verdict.reply,
          badges,
          isAi,
        };

        const nextState: LifeOSState = {
          ...prev,
          profile: nextProfile,
          activeMission: created.active,
          focusMission: created.mission,
          feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
          tutorial: advanceTutorialState(
            prev.tutorial,
            'ONEBOX_JUDGED_NO_BROADCAST',
          ),
        };
        stateRef.current = nextState;
        setState(nextState);
        return;
      }

      // 4. 申请兑换奖励 -> 动态报价核销（足够则批条并弹窗，不足则推送赚钱任务无弹窗）
      if (verdict.intent === 'REDEEM_REWARD') {
        const cost = Math.max(10, verdict.rewardCost ?? 35);
        const rewardTitle = verdict.actionTitle || userText.slice(0, 22);

        if (prev.coins >= cost) {
          playCoinRedeemSound(prev.settings.soundEnabled);
          badges.push(`金币 -${cost}`, '已批条放行');
          spawnFloatingTexts([
            { text: '批条放行', color: '#FACC15', offsetX: 0, delayMs: 0 },
            { text: `金币 -${cost}`, color: '#F4F4F0', offsetX: 16, delayMs: 110 },
          ]);

          const redeemLog: GrowthLogEntry = {
            id: uid('log'),
            timestamp: now,
            dateKey: todayKey,
            type: 'redeem',
            title: `系统核销：${rewardTitle}`,
            coinChange: -cost,
          };

          const feedEntry: FeedEntry = {
            id: uid('fd'),
            timestamp: now,
            userText,
            intent: verdict.intent,
            reply: verdict.reply,
            badges,
            isAi,
          };

          const nextState: LifeOSState = {
            ...prev,
            profile: nextProfile,
            coins: prev.coins - cost,
            feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
            logs: [redeemLog, ...prev.logs].slice(0, SYSTEM_CONFIG.MAX_LOG_ENTRIES),
            tutorial: advanceTutorialState(
              prev.tutorial,
              'ONEBOX_JUDGED_WITH_BROADCAST',
            ),
          };
          stateRef.current = nextState;
          setState(nextState);

          const bcPayload: BroadcastPayload = {
            id: uid('bc'),
            variant: 'redeem',
            badgeText: '系统已准许犒赏放行',
            questTitle: rewardTitle,
            personaLine: verdict.reply,
            newMemoryNote: addedMemoryNote,
            coinChange: -cost,
          };
          broadcastRef.current = bcPayload;
          setBroadcast(bcPayload);
          return;
        }

        // 金币不足：警告提示 + 若附带赚钱任务则推送到焦点卡（无中央弹窗）
        playWarningSound(prev.settings.soundEnabled);
        badges.push(`需 ${cost} 金币（差 ${cost - prev.coins}）`);
        spawnFloatingTexts([
          {
            text: `金币不足（差 ${cost - prev.coins}）`,
            color: '#E60012',
            offsetX: 0,
            delayMs: 0,
          },
        ]);

        let nextFocus = prev.focusMission;
        if (verdict.assignedMission) {
          nextFocus = {
            ...verdict.assignedMission,
            id: uid('fm_earn'),
            isAiGenerated: isAi,
          };
          badges.push('已推送赏金任务');
        }

        const feedEntry: FeedEntry = {
          id: uid('fd'),
          timestamp: now,
          userText,
          intent: verdict.intent,
          reply: verdict.reply,
          badges,
          isAi,
        };

        const nextState: LifeOSState = {
          ...prev,
          profile: nextProfile,
          focusMission: nextFocus,
          feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
          tutorial: advanceTutorialState(
            prev.tutorial,
            'ONEBOX_JUDGED_NO_BROADCAST',
          ),
        };
        stateRef.current = nextState;
        setState(nextState);
        return;
      }

      // 5. UPDATE_CONTEXT / CHITCHAT（无中央播报弹窗）
      playSystemDing(prev.settings.soundEnabled);
      let nextFocus = prev.focusMission;
      if (verdict.assignedMission) {
        nextFocus = {
          ...verdict.assignedMission,
          id: uid('fm_hint'),
          isAiGenerated: isAi,
        };
        badges.push('已生成建议行动');
      }

      const feedEntry: FeedEntry = {
        id: uid('fd'),
        timestamp: now,
        userText,
        intent: verdict.intent,
        reply: verdict.reply,
        badges,
        isAi,
      };

      const nextState: LifeOSState = {
        ...prev,
        profile: nextProfile,
        focusMission: nextFocus,
        feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
        tutorial: advanceTutorialState(
          prev.tutorial,
          'ONEBOX_JUDGED_NO_BROADCAST',
        ),
      };
      stateRef.current = nextState;
      setState(nextState);
    },
    [settlePositiveOutcome, spawnFloatingTexts],
  );

  /** 万能一句话指令框（One-Box）统一提交入口（LLM 超时/异常时自动降级本地规则裁决） */
  const submitOneBoxInput = useCallback(
    async (
      rawText: string,
      options?: { forceOffline?: boolean },
    ): Promise<boolean> => {
      const cleanText = rawText.trim();
      if (!cleanText || isJudgingRef.current) return false;

      isJudgingRef.current = true;
      const myEpoch = mutationEpochRef.current;
      const cfg = llmConfigRef.current;
      const curr = stateRef.current;
      setAiErrorNotice(null);

      if (isLLMConfigured(cfg) && !options?.forceOffline) {
        setIsJudging(true);
        try {
          const verdict = await judgeUserInputWithAI(cfg, curr, cleanText);
          if (mutationEpochRef.current !== myEpoch) return false;
          applyVerdict(cleanText, verdict, true);
          return true;
        } catch (err) {
          if (mutationEpochRef.current !== myEpoch) return false;
          const msg = err instanceof Error ? err.message : 'AI 裁决请求失败';
          setAiErrorNotice(`${msg}（已自动切换离线规则裁决）`);
          const latest = stateRef.current;
          const offlineVerdict = judgeUserInputOffline(latest, cleanText);
          applyVerdict(cleanText, offlineVerdict, false);
          return true;
        } finally {
          if (mutationEpochRef.current === myEpoch) {
            isJudgingRef.current = false;
            setIsJudging(false);
          }
        }
      }

      // 未配 Key 或用户主动选用本地规则裁决（微任务释放锁，拦截同 tick 连击）
      try {
        const offlineVerdict = judgeUserInputOffline(curr, cleanText);
        applyVerdict(cleanText, offlineVerdict, false);
        return true;
      } finally {
        queueMicrotask(() => {
          if (mutationEpochRef.current === myEpoch) {
            isJudgingRef.current = false;
          }
        });
      }
    },
    [applyVerdict],
  );

  /** 刷新首页唯一【当下焦点行动卡】 */
  const refreshFocusMission = useCallback(async () => {
    if (isRefreshingFocusRef.current) return;
    const curr = stateRef.current;
    if (curr.activeMission) return;

    const cfg = llmConfigRef.current;
    const excludeTitle = curr.focusMission?.title;
    const myEpoch = mutationEpochRef.current;

    if (isLLMConfigured(cfg)) {
      isRefreshingFocusRef.current = true;
      setIsRefreshingFocus(true);
      setAiErrorNotice(null);
      try {
        const aiMission = await generateFocusMissionWithAI(cfg, curr, excludeTitle);
        if (mutationEpochRef.current !== myEpoch) return;
        const latest = stateRef.current;
        if (latest.activeMission) return;
        playScanSound(latest.settings.soundEnabled);
        const nextState: LifeOSState = {
          ...latest,
          focusMission: aiMission,
        };
        stateRef.current = nextState;
        setState(nextState);
        return;
      } catch (err) {
        if (mutationEpochRef.current !== myEpoch) return;
        const msg = err instanceof Error ? err.message : 'AI 换任务失败';
        setAiErrorNotice(`${msg}（已切换时间感知离线任务）`);
      } finally {
        if (mutationEpochRef.current === myEpoch) {
          isRefreshingFocusRef.current = false;
          setIsRefreshingFocus(false);
        }
      }
    }

    isRefreshingFocusRef.current = true;
    try {
      const latest = stateRef.current;
      if (latest.activeMission) return;
      const nextOffline = pickOfflineFocusMission(latest, { excludeTitle });
      playScanSound(latest.settings.soundEnabled);
      const nextState: LifeOSState = {
        ...latest,
        focusMission: nextOffline,
      };
      stateRef.current = nextState;
      setState(nextState);
    } finally {
      queueMicrotask(() => {
        if (mutationEpochRef.current === myEpoch) {
          isRefreshingFocusRef.current = false;
        }
      });
    }
  }, []);

  /** 点击【⚡ 接令开干】：启动当前焦点卡倒计时并推进首日引导 */
  const acceptFocusMission = useCallback(() => {
    const curr = stateRef.current;
    if (curr.activeMission) return;
    const target = curr.focusMission ?? pickOfflineFocusMission(curr);
    const now = Date.now();
    const totalSec = Math.max(1, target.durationMinutes) * 60;

    playScanSound(curr.settings.soundEnabled);
    const nextState: LifeOSState = {
      ...curr,
      focusMission: target,
      activeMission: {
        mission: target,
        startedAt: now,
        targetEndTime: now + totalSec * 1000,
        remainingSeconds: totalSec,
        isPaused: false,
      },
      tutorial: advanceTutorialState(curr.tutorial, 'MISSION_ENGAGED'),
    };
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  /** 暂停或恢复进行中任务的倒计时 */
  const toggleMissionPause = useCallback(() => {
    setState((prev) => {
      if (!prev.activeMission) return prev;
      const act = prev.activeMission;
      if (act.isPaused) {
        return {
          ...prev,
          activeMission: {
            ...act,
            isPaused: false,
            targetEndTime: Date.now() + act.remainingSeconds * 1000,
          },
        };
      }
      const left = act.targetEndTime
        ? Math.max(0, Math.ceil((act.targetEndTime - Date.now()) / 1000))
        : act.remainingSeconds;
      return {
        ...prev,
        activeMission: {
          ...act,
          isPaused: true,
          targetEndTime: null,
          remainingSeconds: left,
        },
      };
    });
  }, []);

  /** 放弃当前正在进行的倒计时任务 */
  const abandonActiveMission = useCallback(() => {
    setState((prev) => ({
      ...prev,
      activeMission: null,
    }));
  }, []);

  /** 完成当前倒计时任务并领奖 */
  const completeActiveMission = useCallback(() => {
    const curr = stateRef.current;
    if (!curr.activeMission) return;

    const myEpoch = mutationEpochRef.current;
    const finished = curr.activeMission.mission;
    const nextOfflineFocus = pickOfflineFocusMission(curr, {
      excludeTitle: finished.title,
    });

    const { nextState } = settlePositiveOutcome(curr, {
      title: `【限时达成】${finished.title}`,
      logType: 'sudden',
      baseRewards: finished.rewards,
      baseCoins: finished.coins,
      clearActive: true,
      nextFocusMission: nextOfflineFocus,
    });
    const progressedState: LifeOSState = {
      ...nextState,
      tutorial: advanceTutorialState(nextState.tutorial, 'MISSION_ENGAGED'),
    };
    stateRef.current = progressedState;
    setState(progressedState);

    // 若已配 LLM，后台静默生成下一张贴合最新战报的焦点卡（受 mutationEpochRef 保护）
    const cfg = llmConfigRef.current;
    if (isLLMConfigured(cfg)) {
      generateFocusMissionWithAI(cfg, progressedState, finished.title)
        .then((freshAi) => {
          if (mutationEpochRef.current !== myEpoch) return;
          setState((p) => {
            if (
              p.activeMission ||
              !p.hasBound ||
              p.focusMission?.id !== nextOfflineFocus.id
            ) {
              return p;
            }
            return { ...p, focusMission: freshAi };
          });
        })
        .catch(() => {});
    }
  }, [settlePositiveOutcome]);

  /** 超时抓包：宿主点击【坦白摸鱼，认罚并急救】 */
  const confessOverdueMission = useCallback(() => {
    const prev = stateRef.current;
    if (
      isConfessingRef.current ||
      !prev.activeMission ||
      !getMissionTimingStatus(prev.activeMission).isOverdueTrap
    ) {
      return;
    }

    isConfessingRef.current = true;
    const myEpoch = mutationEpochRef.current;
    try {
      const overdueTitle = prev.activeMission.mission.title;
      playWarningSound(prev.settings.soundEnabled);
      spawnFloatingTexts([
        { text: '意志 -5', color: '#E60012', offsetX: 0, delayMs: 0 },
        { text: '触发急救破冰', color: '#FACC15', offsetX: 10, delayMs: 120 },
      ]);

      const now = Date.now();
      const todayKey = getLocalDateKey(now);
      const beforeWil = prev.stats.WIL;
      const afterWil = Math.max(0, beforeWil - 5);
      const lostExp = beforeWil - afterWil;

      const rescueTpl = pickOfflineFocusMission(prev, {
        excludeTitle: overdueTitle,
        poolOverride: 'rescue',
      });
      const created = createActiveFromTemplate(rescueTpl, false);

      const debuffLog: GrowthLogEntry = {
        id: uid('log'),
        timestamp: now,
        dateKey: todayKey,
        type: 'debuff',
        title: `超时抓包认罚：${overdueTitle}`,
        statChanges: { WIL: -5 },
      };

      const replyLine = buildOfflineOverdueReply(
        prev,
        overdueTitle,
        created.mission.durationMinutes,
      );
      const feedEntry: FeedEntry = {
        id: uid('fd'),
        timestamp: now,
        userText: `【超时抓包】未按时完成《${overdueTitle}》，坦白摸鱼认罚`,
        intent: 'CONFESS_DEBUFF',
        reply: replyLine,
        badges: ['意志 -5', `切入 ${created.mission.durationMinutes}m 急救`],
        isAi: false,
      };

      const nextState: LifeOSState = {
        ...prev,
        stats: { ...prev.stats, WIL: afterWil },
        totalExp: Math.max(0, prev.totalExp - lostExp),
        activeMission: created.active,
        focusMission: created.mission,
        feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
        logs: [debuffLog, ...prev.logs].slice(0, SYSTEM_CONFIG.MAX_LOG_ENTRIES),
      };
      stateRef.current = nextState;
      setState(nextState);

      const bcPayload: BroadcastPayload = {
        id: uid('bc'),
        variant: 'debuff',
        badgeText: '超时抓包 · 认罚并已切换急救',
        questTitle: overdueTitle,
        personaLine: replyLine,
        statChanges: { WIL: -5 },
      };
      broadcastRef.current = bcPayload;
      setBroadcast(bcPayload);
    } finally {
      queueMicrotask(() => {
        if (mutationEpochRef.current === myEpoch) {
          isConfessingRef.current = false;
        }
      });
    }
  }, [spawnFloatingTexts]);

  /** 首次打开多步觉醒绑定（支持初始属性差异化 + 序章觉醒 + 防连击重入） */
  const bindSystem = useCallback(
    async (payload: BindSystemPayload): Promise<void> => {
      if (stateRef.current.hasBound || isBindingRef.current) return;
      isBindingRef.current = true;
      try {
        mutationEpochRef.current += 1;
        const myEpoch = mutationEpochRef.current;
        isJudgingRef.current = false;
        isRefreshingFocusRef.current = false;
        isRedeemingRef.current = false;
        isConfessingRef.current = false;
        setIsJudging(false);
        setIsRefreshingFocus(false);

        const curr = stateRef.current;
        const finalName = cleanBindText(payload.nickname, 16) || '觉醒者';
        if (payload.newLlmConfig) {
          updateLLMConfig(payload.newLlmConfig);
        }

        const preset =
          ORIGIN_ARCHETYPES[payload.originId] ?? ORIGIN_ARCHETYPES.custom;
        const narrative = buildNarrativeFromBindPayload({
          ...payload,
          nickname: finalName,
        });

        const { stats: initialStats, totalExp: initialTotalExp } =
          computeInitialStatsFromAffinity(
            narrative.primaryAffinity,
            narrative.secondaryAffinity,
          );

        const now = Date.now();
        const todayKey = getLocalDateKey(now);

        const resolvedIdentity =
          cleanBindText(payload.identity, 80) ||
          (payload.originId !== 'custom' ? preset.defaultIdentity : '');
        const resolvedMainline =
          cleanBindText(payload.currentMainline, 120) || preset.defaultMainline;
        const resolvedWeaknesses =
          cleanBindText(payload.weaknesses, 80) || preset.defaultWeaknesses;

        const draftProfile: HostProfile = {
          ...curr.profile,
          identity: resolvedIdentity,
          currentMainline: resolvedMainline,
          weaknesses: resolvedWeaknesses,
          narrative,
          updatedAt: now,
        };

        const awakeningLog: GrowthLogEntry = {
          id: uid('log_awake'),
          timestamp: now,
          dateKey: todayKey,
          type: 'quest',
          title: `序章觉醒 · ${narrative.storyActTitle}`,
          statChanges: initialStats,
        };

        const baseSnapshot: LifeOSState = {
          ...curr,
          hasBound: true,
          nickname: finalName,
          profile: draftProfile,
          stats: initialStats,
          totalExp: initialTotalExp,
          activeMission: null,
          logs: [awakeningLog, ...curr.logs].slice(
            0,
            SYSTEM_CONFIG.MAX_LOG_ENTRIES,
          ),
          settings: {
            ...curr.settings,
            persona: payload.persona,
          },
          tutorial: createInitialTutorialState('in_progress'),
        };

        const starterFocus = pickOfflineFocusMission(baseSnapshot, {
          isStarter: true,
        });
        const offlineGenesis = buildOfflineOnboardingGenesis(
          baseSnapshot,
          starterFocus,
        );

        const mergedMemories = offlineGenesis.initialMemory
          ? mergeMemories(
              baseSnapshot.profile.memories,
              [offlineGenesis.initialMemory],
              'ai',
            ).list
          : baseSnapshot.profile.memories;

        const nextSnapshot: LifeOSState = {
          ...baseSnapshot,
          profile: {
            ...baseSnapshot.profile,
            memories: mergedMemories,
            narrative: {
              ...narrative,
              storyActTitle: offlineGenesis.storyActTitle,
              openingHook: offlineGenesis.openingHook,
            },
          },
          focusMission: offlineGenesis.starterMission,
        };

        playLevelUpSound(nextSnapshot.settings.soundEnabled);
        stateRef.current = nextSnapshot;
        setState(nextSnapshot);

        spawnFloatingTexts([
          {
            text: narrative.storyActTitle,
            color: '#FACC15',
            offsetX: 0,
            delayMs: 0,
          },
          {
            text: `${STAT_META[narrative.primaryAffinity].name} +${initialStats[narrative.primaryAffinity]}`,
            color: '#F4F4F0',
            offsetX: 14,
            delayMs: 110,
          },
        ]);

        const prologueBroadcastId = uid('bc_prologue');
        const bcPayload: BroadcastPayload = {
          id: prologueBroadcastId,
          variant: 'prologue',
          badgeText: `序章觉醒 · ${narrative.originLabel}`,
          questTitle: offlineGenesis.storyActTitle,
          personaLine: offlineGenesis.prologueLine,
          newMemoryNote: offlineGenesis.initialMemory,
          statChanges: initialStats,
          expGain: initialTotalExp,
        };
        broadcastRef.current = bcPayload;
        setBroadcast(bcPayload);

        const activeCfg = payload.newLlmConfig ?? llmConfigRef.current;
        if (isLLMConfigured(activeCfg)) {
          llmConfigRef.current = activeCfg;
          generateOnboardingGenesisWithAI(activeCfg, nextSnapshot, {
            timeoutMs: 12000,
          })
            .then((aiGenesis) => {
              if (
                mutationEpochRef.current !== myEpoch ||
                !aiGenesis.isAiGenerated
              ) {
                return;
              }
              setState((prev) => {
                if (!prev.hasBound) return prev;
                const nextMems = aiGenesis.initialMemory
                  ? mergeMemories(
                      prev.profile.memories,
                      [aiGenesis.initialMemory],
                      'ai',
                    ).list
                  : prev.profile.memories;
                const canUpgradeStarter =
                  !prev.activeMission &&
                  prev.logs.length <= 1 &&
                  prev.focusMission?.id === offlineGenesis.starterMission.id;
                return {
                  ...prev,
                  profile: {
                    ...prev.profile,
                    memories: nextMems,
                    narrative: {
                      ...prev.profile.narrative,
                      storyActTitle: aiGenesis.storyActTitle,
                      openingHook: aiGenesis.openingHook,
                    },
                  },
                  focusMission: canUpgradeStarter
                    ? aiGenesis.starterMission
                    : prev.focusMission,
                };
              });

              setBroadcast((currBc) => {
                if (currBc?.id !== prologueBroadcastId) return currBc;
                const updatedBc: BroadcastPayload = {
                  ...currBc,
                  questTitle: aiGenesis.storyActTitle,
                  personaLine: aiGenesis.prologueLine,
                  newMemoryNote: aiGenesis.initialMemory ?? currBc.newMemoryNote,
                };
                broadcastRef.current = updatedBc;
                return updatedBc;
              });
            })
            .catch(() => {});
        }
      } finally {
        isBindingRef.current = false;
      }
    },
    [spawnFloatingTexts, updateLLMConfig],
  );

  /** 修改宿主昵称 */
  const updateNickname = useCallback((newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      nickname: trimmed.slice(0, 16),
    }));
  }, []);

  /** 更新宿主隐藏画像字段 */
  const updateHostProfile = useCallback(
    (
      patch: Partial<
        Pick<
          HostProfile,
          'identity' | 'currentMainline' | 'weaknesses' | 'energyRhythm'
        >
      >,
    ) => {
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          ...patch,
          updatedAt: Date.now(),
        },
      }));
    },
    [],
  );

  /** 手动补充长期记忆 */
  const addHostMemory = useCallback((content: string) => {
    const clean = content.trim();
    if (!clean) return;
    setState((prev) => {
      const merged = mergeMemories(prev.profile.memories, [clean], 'manual');
      return {
        ...prev,
        profile: {
          ...prev.profile,
          memories: merged.list,
          updatedAt: Date.now(),
        },
      };
    });
  }, []);

  /** 删除长期记忆 */
  const deleteHostMemory = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        memories: prev.profile.memories.filter((m) => m.id !== id),
      },
    }));
  }, []);

  /** 商城列表预设/自定义兑换（含同 tick 防重入与同步扣款） */
  const redeemShopReward = useCallback(
    (reward: ShopReward): { ok: boolean; errorMsg?: string } => {
      if (isRedeemingRef.current) return { ok: false };
      if (!Number.isFinite(reward.cost) || reward.cost <= 0) {
        return {
          ok: false,
          errorMsg: '奖励价格异常，请先删除后重新上架！',
        };
      }
      const curr = stateRef.current;
      if (curr.coins < reward.cost) {
        playWarningSound(curr.settings.soundEnabled);
        return {
          ok: false,
          errorMsg: `金币不足（差 ${reward.cost - curr.coins} 金币），快回主页汇报成果或接单赚赏金吧！`,
        };
      }

      isRedeemingRef.current = true;
      const myEpoch = mutationEpochRef.current;
      try {
        playCoinRedeemSound(curr.settings.soundEnabled);
        spawnFloatingTexts([
          { text: '兑换成功', color: '#FACC15', offsetX: 0, delayMs: 0 },
          { text: `金币 -${reward.cost}`, color: '#F4F4F0', offsetX: 16, delayMs: 110 },
        ]);

        const now = Date.now();
        const todayKey = getLocalDateKey(now);

        const logEntry: GrowthLogEntry = {
          id: uid('log'),
          timestamp: now,
          dateKey: todayKey,
          type: 'redeem',
          title: `商城兑换：${reward.title}`,
          coinChange: -reward.cost,
        };
        const nextState: LifeOSState = {
          ...curr,
          coins: Math.max(0, curr.coins - reward.cost),
          logs: [logEntry, ...curr.logs].slice(0, SYSTEM_CONFIG.MAX_LOG_ENTRIES),
        };
        stateRef.current = nextState;
        setState(nextState);

        const bcPayload: BroadcastPayload = {
          id: uid('bc'),
          variant: 'redeem',
          badgeText: '系统商城物资核销成功',
          questTitle: reward.title,
          personaLine: pickPersonaLine(curr.settings.persona, 'redeem'),
          coinChange: -reward.cost,
        };
        broadcastRef.current = bcPayload;
        setBroadcast(bcPayload);

        return { ok: true };
      } finally {
        queueMicrotask(() => {
          if (mutationEpochRef.current === myEpoch) {
            isRedeemingRef.current = false;
          }
        });
      }
    },
    [spawnFloatingTexts],
  );

  const addCustomShopReward = useCallback(
    (input: Omit<ShopReward, 'id' | 'isCustom'>) => {
      const newReward: ShopReward = {
        ...input,
        id: uid('rw_c'),
        isCustom: true,
      };
      setState((prev) => ({
        ...prev,
        shopRewards: [newReward, ...prev.shopRewards],
      }));
    },
    [],
  );

  const deleteShopReward = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      shopRewards: prev.shopRewards.filter((r) => r.id !== id),
    }));
  }, []);

  const setPersona = useCallback((persona: PersonaType) => {
    playSystemDing(stateRef.current.settings.soundEnabled);
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, persona },
    }));
  }, []);

  /** 开关音效（StrictMode 安全：副作用在 updater 外部触发） */
  const toggleSound = useCallback(() => {
    const nextSound = !stateRef.current.settings.soundEnabled;
    if (nextSound) {
      playSystemDing(true);
    }
    stateRef.current = {
      ...stateRef.current,
      settings: { ...stateRef.current.settings, soundEnabled: nextSound },
    };
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, soundEnabled: nextSound },
    }));
  }, []);

  const exportBackup = useCallback(() => {
    exportStateAsJson(stateRef.current);
  }, []);

  const importBackupJson = useCallback(
    (rawText: string): { ok: boolean; message: string } => {
      try {
        const parsed = JSON.parse(rawText);
        const validated = sanitizeState(parsed);
        if (!validated) {
          return {
            ok: false,
            message: '存档文件结构无效，请确认是否为《逆袭系统》导出的 JSON！',
          };
        }
        mutationEpochRef.current += 1;
        isJudgingRef.current = false;
        isRefreshingFocusRef.current = false;
        isBindingRef.current = false;
        isRedeemingRef.current = false;
        isConfessingRef.current = false;
        setIsJudging(false);
        setIsRefreshingFocus(false);
        broadcastRef.current = null;
        setBroadcast(null);
        setAiErrorNotice(null);
        setFloatingItems([]);

        const migratedTutorial =
          validated.tutorial.status === 'not_started'
            ? createCompletedTutorialState()
            : validated.tutorial;

        const restored = reconcileTutorialWithoutBroadcast({
          ...validated,
          hasBound: true,
          tutorial: migratedTutorial,
          focusMission:
            validated.focusMission ?? pickOfflineFocusMission(validated),
        });
        stateRef.current = restored;
        setState(restored);
        playLevelUpSound(restored.settings.soundEnabled);
        return {
          ok: true,
          message: `存档恢复成功！欢迎归来，${restored.nickname}！`,
        };
      } catch {
        return { ok: false, message: 'JSON 解析失败，文件可能已损坏。' };
      }
    },
    [],
  );

  const resetAllData = useCallback(() => {
    mutationEpochRef.current += 1;
    isJudgingRef.current = false;
    isRefreshingFocusRef.current = false;
    isBindingRef.current = false;
    isRedeemingRef.current = false;
    isConfessingRef.current = false;
    setIsJudging(false);
    setIsRefreshingFocus(false);
    broadcastRef.current = null;
    setBroadcast(null);
    setAiErrorNotice(null);
    setFloatingItems([]);

    const fresh = createInitialState();
    fresh.focusMission = pickOfflineFocusMission(fresh);
    stateRef.current = fresh;
    setState(fresh);
  }, []);

  const dismissBroadcast = useCallback(() => {
    const currentBc = broadcastRef.current;
    broadcastRef.current = null;
    setBroadcast(null);

    if (currentBc && currentBc.variant !== 'prologue') {
      setState((prev) => {
        const nextTutorial = advanceTutorialState(
          prev.tutorial,
          'GROWTH_DISMISSED',
        );
        if (nextTutorial === prev.tutorial) return prev;
        const nextState = { ...prev, tutorial: nextTutorial };
        stateRef.current = nextState;
        return nextState;
      });
    }
  }, []);

  /** 新手引导第 4 幕：访问【档案与资产】面板完成闭环 */
  const recordTutorialVisitVault = useCallback((_subTab?: string) => {
    const curr = stateRef.current;
    if (curr.tutorial.status !== 'in_progress') return;
    if (
      curr.tutorial.currentStep === 'INSPECT_GROWTH_FEEDBACK' &&
      broadcastRef.current !== null
    ) {
      return;
    }

    const nextTutorial = advanceTutorialState(curr.tutorial, 'VAULT_VISITED');
    if (nextTutorial === curr.tutorial) return;
    const nextState: LifeOSState = { ...curr, tutorial: nextTutorial };
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  /** 跳过首日新手引导 */
  const skipTutorial = useCallback(() => {
    const curr = stateRef.current;
    if (
      curr.tutorial.status === 'completed' ||
      curr.tutorial.status === 'skipped'
    ) {
      return;
    }
    const nextState: LifeOSState = {
      ...curr,
      tutorial: {
        ...curr.tutorial,
        status: 'skipped',
        completedAt: Date.now(),
      },
    };
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  /** 重播首日新手引导（可在设置中重新启用） */
  const replayTutorial = useCallback(() => {
    const curr = stateRef.current;
    if (!curr.hasBound) return;
    const nextState: LifeOSState = {
      ...curr,
      tutorial: createInitialTutorialState('in_progress'),
    };
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  const examplePrompts = useMemo(
    () => getOriginExamplePrompts(state.profile.narrative),
    [state.profile.narrative],
  );

  return {
    state,
    llmConfig,
    hasLLMKey: isLLMConfigured(llmConfig),
    broadcast,
    floatingItems,
    isJudging,
    isRefreshingFocus,
    aiErrorNotice,
    clearAiError,
    updateLLMConfig,
    bindSystem,
    updateNickname,
    updateHostProfile,
    addHostMemory,
    deleteHostMemory,
    submitOneBoxInput,
    refreshFocusMission,
    acceptFocusMission,
    toggleMissionPause,
    abandonActiveMission,
    completeActiveMission,
    confessOverdueMission,
    redeemShopReward,
    addCustomShopReward,
    deleteShopReward,
    setPersona,
    toggleSound,
    exportBackup,
    importBackupJson,
    resetAllData,
    dismissBroadcast,
    recordTutorialVisitVault,
    skipTutorial,
    replayTutorial,
    examplePrompts,
  };
}
