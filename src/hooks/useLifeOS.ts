import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getRealmInfo,
  pickPersonaLine,
  STAT_KEYS,
  STAT_META,
  SYSTEM_CONFIG,
} from '../config/systemConfig';
import type {
  ActiveMission,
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
  judgeUserInputWithAI,
} from '../utils/aiDirector';
import { isLLMConfigured, loadLLMConfig, saveLLMConfig } from '../utils/llm';
import { judgeUserInputOffline } from '../utils/offlineRouter';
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
import { pickOfflineFocusMission } from '../utils/timeContext';

/** 生成简短唯一 ID */
function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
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

/** 《逆袭系统 · LifeOS 2.0》核心全托管状态机 Hook */
export function useLifeOS() {
  const [state, setState] = useState<LifeOSState>(() => {
    const loaded = loadStateFromStorage();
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

      if (isCrit) badges.push('⚡ 命运暴击×2');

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
        badges.push(`👑 晋升 ${newRealm.fullLabel}`);
        playLevelUpSound(baseState.settings.soundEnabled);
      } else if (isCrit) {
        playCritSound(baseState.settings.soundEnabled);
      } else {
        playSystemDing(baseState.settings.soundEnabled);
      }

      const floats: Omit<FloatingTextItem, 'id'>[] = [];
      if (isCrit) {
        floats.push({
          text: '⚡ 命运暴击 ×2！',
          color: '#FBBF24',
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
            color: isCrit ? '#FBBF24' : STAT_META[key].colorHex,
            offsetX: ((idx % 3) - 1) * 34,
            delayMs: (isCrit ? 110 : 0) + idx * 95,
          });
          idx++;
        }
      }
      if (finalCoins > 0) {
        floats.push({
          text: `金币 +${finalCoins}`,
          color: '#F59E0B',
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
        badges.push('🎯 更新隐藏画像');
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
          badges.push(`🧠 记住规律`);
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

      setBroadcast({
        id: uid('bc'),
        variant: isCrit ? 'crit' : 'normal',
        badgeText: isCrit
          ? '⚡ 叮！触发命运暴击（收益翻倍）'
          : params.logType === 'demon'
            ? '🔥 叮！成功反杀心魔'
            : params.logType === 'sudden'
              ? '⚡ 叮！限时行动结算完成'
              : '✨ 叮！系统实绩核验入账',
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
      });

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

      // 1. 先处理“成果汇报 / 反杀心魔”结算
      if (verdict.intent === 'CLAIM_DONE') {
        const { nextState } = settlePositiveOutcome(prev, {
          title: verdict.actionTitle || userText.slice(0, 24),
          logType: verdict.isDemonSlay ? 'demon' : 'quest',
          baseRewards: verdict.statDelta ?? { INT: 5, GOL: 4 },
          baseCoins: verdict.coins ?? 16,
          customReply: verdict.reply,
          extraProfilePatch: verdict.profilePatch,
          extraMemories: verdict.newMemories,
          feedUserText: userText,
          isAiVerdict: isAi,
        });
        setState(nextState);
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
        badges.push('🎯 已更新隐藏主线');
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
          badges.push(`🧠 沉淀 ${merged.added.length} 条记忆`);
        }
      }

      // 2. 破戒扣分 + 立刻拉起急救任务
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
              color: '#EF4444',
              offsetX: ((idx % 2) - 0.5) * 44,
              delayMs: idx * 100,
            });
            idx++;
          }
        }
        spawnFloatingTexts(floats);

        // 若 AI 未主动返回急救任务，使用 5 分钟零阻力破冰急救兜底，确保破戒后立即止损
        const rescueTemplate =
          verdict.assignedMission ??
          pickOfflineFocusMission(prev, prev.focusMission?.title, 'rescue');
        const created = createActiveFromTemplate(
          rescueTemplate,
          Boolean(verdict.assignedMission && isAi),
        );
        const nextActive = created.active;
        const nextFocus = created.mission;
        badges.push(`⏱️ 已拉起 ${created.mission.durationMinutes}m 急救`);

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

        setState({
          ...prev,
          profile: nextProfile,
          stats: nextStats,
          totalExp: Math.max(0, prev.totalExp - actualExpLost),
          activeMission: nextActive,
          focusMission: nextFocus,
          feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
          logs: [debuffLog, ...prev.logs].slice(0, SYSTEM_CONFIG.MAX_LOG_ENTRIES),
        });

        setBroadcast({
          id: uid('bc'),
          variant: 'debuff',
          badgeText: '⚠️ 警报！检测到失控破戒',
          questTitle: verdict.actionTitle || '破戒扣分记录',
          personaLine: verdict.reply,
          newMemoryNote: addedMemoryNote,
          statChanges: debuffDelta,
        });
        return;
      }

      // 3. 请求派单（急救 / 卡壳 / 空档） -> 立即激活倒计时任务
      if (verdict.intent === 'REQUEST_QUEST') {
        playScanSound(prev.settings.soundEnabled);
        const tpl =
          verdict.assignedMission ??
          pickOfflineFocusMission(prev, prev.focusMission?.title, 'rescue');
        const created = createActiveFromTemplate(tpl, isAi);
        badges.push(`⚡ 已启动 ${created.mission.durationMinutes}m 任务`);

        const feedEntry: FeedEntry = {
          id: uid('fd'),
          timestamp: now,
          userText,
          intent: verdict.intent,
          reply: verdict.reply,
          badges,
          isAi,
        };

        setState({
          ...prev,
          profile: nextProfile,
          activeMission: created.active,
          focusMission: created.mission,
          feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
        });
        return;
      }

      // 4. 申请兑换奖励 -> 动态报价核销（足够则批条，不足则推荐赚钱任务）
      if (verdict.intent === 'REDEEM_REWARD') {
        const cost = Math.max(10, verdict.rewardCost ?? 35);
        const rewardTitle = verdict.actionTitle || userText.slice(0, 22);

        if (prev.coins >= cost) {
          playCoinRedeemSound(prev.settings.soundEnabled);
          badges.push(`金币 -${cost}`, '🎉 已批条放行');
          spawnFloatingTexts([
            { text: '🎉 批条放行！', color: '#FBBF24', offsetX: 0, delayMs: 0 },
            { text: `金币 -${cost}`, color: '#06B6D4', offsetX: 16, delayMs: 110 },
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

          setState({
            ...prev,
            profile: nextProfile,
            coins: prev.coins - cost,
            feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
            logs: [redeemLog, ...prev.logs].slice(0, SYSTEM_CONFIG.MAX_LOG_ENTRIES),
          });

          setBroadcast({
            id: uid('bc'),
            variant: 'redeem',
            badgeText: '🎉 叮！系统已准许犒赏放行',
            questTitle: rewardTitle,
            personaLine: verdict.reply,
            newMemoryNote: addedMemoryNote,
            coinChange: -cost,
          });
          return;
        }

        // 金币不足：警告提示 + 若附带赚钱任务则推送到焦点卡
        playWarningSound(prev.settings.soundEnabled);
        badges.push(`需 ${cost} 金币（差 ${cost - prev.coins}）`);
        spawnFloatingTexts([
          {
            text: `金币不足（差 ${cost - prev.coins}）`,
            color: '#EF4444',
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
          badges.push('🎯 已推送赏金任务');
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

        setState({
          ...prev,
          profile: nextProfile,
          focusMission: nextFocus,
          feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
        });
        return;
      }

      // 5. UPDATE_CONTEXT / CHITCHAT
      playSystemDing(prev.settings.soundEnabled);
      let nextFocus = prev.focusMission;
      if (verdict.assignedMission) {
        nextFocus = {
          ...verdict.assignedMission,
          id: uid('fm_hint'),
          isAiGenerated: isAi,
        };
        badges.push('⚡ 已生成建议行动');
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

      setState({
        ...prev,
        profile: nextProfile,
        focusMission: nextFocus,
        feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
      });
    },
    [settlePositiveOutcome, spawnFloatingTexts],
  );

  /** 万能一句话指令框（One-Box）统一提交入口 */
  const submitOneBoxInput = useCallback(
    async (
      rawText: string,
      options?: { forceOffline?: boolean },
    ): Promise<boolean> => {
      const cleanText = rawText.trim();
      if (!cleanText || isJudging) return false;

      const cfg = llmConfigRef.current;
      const curr = stateRef.current;
      setAiErrorNotice(null);

      if (isLLMConfigured(cfg) && !options?.forceOffline) {
        setIsJudging(true);
        try {
          const verdict = await judgeUserInputWithAI(cfg, curr, cleanText);
          applyVerdict(cleanText, verdict, true);
          return true;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'AI 裁决请求失败';
          setAiErrorNotice(msg);
          return false;
        } finally {
          setIsJudging(false);
        }
      }

      // 未配 Key 或用户主动选用本地规则裁决
      const offlineVerdict = judgeUserInputOffline(curr, cleanText);
      applyVerdict(cleanText, offlineVerdict, false);
      return true;
    },
    [applyVerdict, isJudging],
  );

  /** 刷新首页唯一【当下焦点行动卡】 */
  const refreshFocusMission = useCallback(async () => {
    const curr = stateRef.current;
    const cfg = llmConfigRef.current;
    const excludeTitle = curr.focusMission?.title;

    if (isLLMConfigured(cfg)) {
      setIsRefreshingFocus(true);
      setAiErrorNotice(null);
      try {
        const aiMission = await generateFocusMissionWithAI(cfg, curr, excludeTitle);
        playScanSound(curr.settings.soundEnabled);
        setState((prev) => ({
          ...prev,
          focusMission: aiMission,
        }));
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI 换任务失败';
        setAiErrorNotice(`${msg}（已切换时间感知离线任务）`);
      } finally {
        setIsRefreshingFocus(false);
      }
    }

    const nextOffline = pickOfflineFocusMission(curr, excludeTitle);
    playScanSound(curr.settings.soundEnabled);
    setState((prev) => ({
      ...prev,
      focusMission: nextOffline,
    }));
  }, []);

  /** 点击【⚡ 接令开干】：启动当前焦点卡倒计时 */
  const acceptFocusMission = useCallback(() => {
    const curr = stateRef.current;
    const target = curr.focusMission ?? pickOfflineFocusMission(curr);
    const now = Date.now();
    const totalSec = Math.max(1, target.durationMinutes) * 60;

    playScanSound(curr.settings.soundEnabled);
    setState((prev) => ({
      ...prev,
      focusMission: target,
      activeMission: {
        mission: target,
        startedAt: now,
        targetEndTime: now + totalSec * 1000,
        remainingSeconds: totalSec,
        isPaused: false,
      },
    }));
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
    const finished = curr.activeMission.mission;
    const nextOfflineFocus = pickOfflineFocusMission(curr, finished.title);

    const { nextState } = settlePositiveOutcome(curr, {
      title: `【限时达成】${finished.title}`,
      logType: 'sudden',
      baseRewards: finished.rewards,
      baseCoins: finished.coins,
      clearActive: true,
      nextFocusMission: nextOfflineFocus,
    });
    setState(nextState);

    // 若已配 LLM，后台静默生成下一张贴合最新战报的焦点卡（失败静默不打扰）
    const cfg = llmConfigRef.current;
    if (isLLMConfigured(cfg)) {
      generateFocusMissionWithAI(cfg, nextState, finished.title)
        .then((freshAi) => {
          setState((p) => {
            if (p.activeMission) return p;
            return { ...p, focusMission: freshAi };
          });
        })
        .catch(() => {});
    }
  }, [settlePositiveOutcome]);

  /** 🚨 超时抓包：宿主点击【坦白摸鱼，认罚并急救】 */
  const confessOverdueMission = useCallback(() => {
    const prev = stateRef.current;
    if (!prev.activeMission) return;

    const overdueTitle = prev.activeMission.mission.title;
    playWarningSound(prev.settings.soundEnabled);
    spawnFloatingTexts([
      { text: '意志 -5', color: '#EF4444', offsetX: 0, delayMs: 0 },
      { text: '🚨 触发 5m 急救破冰', color: '#F59E0B', offsetX: 10, delayMs: 120 },
    ]);

    const now = Date.now();
    const todayKey = getLocalDateKey(now);
    const beforeWil = prev.stats.WIL;
    const afterWil = Math.max(0, beforeWil - 5);
    const lostExp = beforeWil - afterWil;

    const rescueTpl = pickOfflineFocusMission(prev, overdueTitle, 'rescue');
    const created = createActiveFromTemplate(rescueTpl, false);

    const debuffLog: GrowthLogEntry = {
      id: uid('log'),
      timestamp: now,
      dateKey: todayKey,
      type: 'debuff',
      title: `超时抓包认罚：${overdueTitle}`,
      statChanges: { WIL: -5 },
    };

    const replyLine = `超时了才回来？算你老实认栽。已扣意志 -5，同时直接给你切了 5 分钟最小急救破冰，别让愧疚感变成继续刷手机的借口！`;
    const feedEntry: FeedEntry = {
      id: uid('fd'),
      timestamp: now,
      userText: `【超时抓包】未按时完成《${overdueTitle}》，坦白摸鱼认罚`,
      intent: 'CONFESS_DEBUFF',
      reply: replyLine,
      badges: ['意志 -5', `⏱️ 切入 ${created.mission.durationMinutes}m 急救`],
      isAi: false,
    };

    setState({
      ...prev,
      stats: { ...prev.stats, WIL: afterWil },
      totalExp: Math.max(0, prev.totalExp - lostExp),
      activeMission: created.active,
      focusMission: created.mission,
      feed: [feedEntry, ...prev.feed].slice(0, SYSTEM_CONFIG.MAX_FEED_ENTRIES),
      logs: [debuffLog, ...prev.logs].slice(0, SYSTEM_CONFIG.MAX_LOG_ENTRIES),
    });

    setBroadcast({
      id: uid('bc'),
      variant: 'debuff',
      badgeText: '🚨 超时抓包 · 认罚并已切换急救',
      questTitle: overdueTitle,
      personaLine: replyLine,
      statChanges: { WIL: -5 },
    });
  }, [spawnFloatingTexts]);

  /** 首次打开极简觉醒绑定 */
  const bindSystem = useCallback(
    async (params: {
      nickname: string;
      introText?: string;
      newLlmConfig?: LLMConfig;
    }) => {
      const finalName = params.nickname.trim() || '觉醒者';
      if (params.newLlmConfig) {
        updateLLMConfig(params.newLlmConfig);
      }

      const intro = params.introText?.trim() ?? '';
      const curr = stateRef.current;

      const nextProfile: HostProfile = {
        ...curr.profile,
        currentMainline: intro || curr.profile.currentMainline,
        updatedAt: Date.now(),
      };

      const nextSnapshot: LifeOSState = {
        ...curr,
        hasBound: true,
        nickname: finalName.slice(0, 16),
        profile: nextProfile,
      };
      nextSnapshot.focusMission = pickOfflineFocusMission(nextSnapshot);

      playLevelUpSound(curr.settings.soundEnabled);
      setState(nextSnapshot);
      stateRef.current = nextSnapshot;

      spawnFloatingTexts([
        { text: '⚡ 逆袭系统绑定成功！', color: '#F59E0B', offsetX: 0, delayMs: 0 },
        { text: '全托管中枢已就位', color: '#06B6D4', offsetX: 12, delayMs: 120 },
      ]);

      const activeCfg = params.newLlmConfig ?? llmConfigRef.current;
      if (isLLMConfigured(activeCfg)) {
        llmConfigRef.current = activeCfg;
        if (intro) {
          judgeUserInputWithAI(activeCfg, nextSnapshot, intro)
            .then((verdict) => {
              applyVerdict(intro, verdict, true);
            })
            .catch(() => {});
        }
        generateFocusMissionWithAI(activeCfg, nextSnapshot)
          .then((aiFocus) => {
            setState((p) => (p.activeMission ? p : { ...p, focusMission: aiFocus }));
          })
          .catch(() => {});
      }
    },
    [applyVerdict, spawnFloatingTexts, updateLLMConfig],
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

  /** 商城列表预设/自定义兑换 */
  const redeemShopReward = useCallback(
    (reward: ShopReward): { ok: boolean; errorMsg?: string } => {
      if (state.coins < reward.cost) {
        playWarningSound(state.settings.soundEnabled);
        return {
          ok: false,
          errorMsg: `金币不足（差 ${reward.cost - state.coins} 金币），快回主页汇报成果或接单赚赏金吧！`,
        };
      }

      playCoinRedeemSound(state.settings.soundEnabled);
      spawnFloatingTexts([
        { text: '🎉 兑换成功！', color: '#FBBF24', offsetX: 0, delayMs: 0 },
        { text: `金币 -${reward.cost}`, color: '#06B6D4', offsetX: 16, delayMs: 110 },
      ]);

      const now = Date.now();
      const todayKey = getLocalDateKey(now);

      setState((prev) => {
        const logEntry: GrowthLogEntry = {
          id: uid('log'),
          timestamp: now,
          dateKey: todayKey,
          type: 'redeem',
          title: `商城兑换：${reward.title}`,
          coinChange: -reward.cost,
        };
        return {
          ...prev,
          coins: Math.max(0, prev.coins - reward.cost),
          logs: [logEntry, ...prev.logs].slice(0, SYSTEM_CONFIG.MAX_LOG_ENTRIES),
        };
      });

      setBroadcast({
        id: uid('bc'),
        variant: 'redeem',
        badgeText: '🎉 叮！系统商城物资核销成功',
        questTitle: reward.title,
        personaLine: pickPersonaLine(state.settings.persona, 'redeem'),
        coinChange: -reward.cost,
      });

      return { ok: true };
    },
    [spawnFloatingTexts, state.coins, state.settings.persona, state.settings.soundEnabled],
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

  const setPersona = useCallback(
    (persona: PersonaType) => {
      playSystemDing(state.settings.soundEnabled);
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, persona },
      }));
    },
    [state.settings.soundEnabled],
  );

  const toggleSound = useCallback(() => {
    setState((prev) => {
      const nextSound = !prev.settings.soundEnabled;
      if (nextSound) {
        playSystemDing(true);
      }
      return {
        ...prev,
        settings: { ...prev.settings, soundEnabled: nextSound },
      };
    });
  }, []);

  const exportBackup = useCallback(() => {
    exportStateAsJson(state);
  }, [state]);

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
        const restored: LifeOSState = {
          ...validated,
          hasBound: true,
          focusMission:
            validated.focusMission ?? pickOfflineFocusMission(validated),
        };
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
    const fresh = createInitialState();
    fresh.focusMission = pickOfflineFocusMission(fresh);
    setBroadcast(null);
    setAiErrorNotice(null);
    setState(fresh);
  }, []);

  const dismissBroadcast = useCallback(() => {
    setBroadcast(null);
  }, []);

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
  };
}
