import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coffee,
  Coins,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Gamepad2,
  Gift,
  History,
  Loader2,
  Moon,
  Plus,
  RotateCcw,
  Trash2,
  Tv,
  Upload,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PERSONA_META, STAT_KEYS, STAT_META } from '../config/systemConfig';
import type {
  GrowthLogEntry,
  HostProfile,
  LifeOSState,
  LLMConfig,
  PersonaType,
  ShopReward,
  TutorialStatus,
} from '../types/system';
import { LLM_PROVIDER_PRESETS, testLLMConnection } from '../utils/llm';
import { formatFriendlyDate, formatTimeHM } from '../utils/storage';
import { AnimatedNumber } from './AnimatedNumber';

export type VaultSubTab = 'logs' | 'cognitive' | 'shop' | 'settings';

interface VaultPanelProps {
  state: LifeOSState;
  llmConfig: LLMConfig;
  initialSubTab?: VaultSubTab;
  onVisitSubTab?: (tab: VaultSubTab) => void;
  onReplayTutorial?: () => void;
  onSaveLLMConfig: (cfg: LLMConfig) => void;
  onUpdateProfile: (
    patch: Partial<
      Pick<
        HostProfile,
        'identity' | 'currentMainline' | 'weaknesses' | 'energyRhythm'
      >
    >,
  ) => void;
  onAddMemory: (text: string) => void;
  onDeleteMemory: (id: string) => void;
  onRedeem: (reward: ShopReward) => { ok: boolean; errorMsg?: string };
  onAddReward: (input: Omit<ShopReward, 'id' | 'isCustom'>) => void;
  onDeleteReward: (id: string) => void;
  onSetPersona: (persona: PersonaType) => void;
  onToggleSound: () => void;
  onExportBackup: () => void;
  onImportBackup: (rawText: string) => { ok: boolean; message: string };
  onResetAll: () => void;
}

const REWARD_ICONS = {
  tv: Tv,
  coffee: Coffee,
  moon: Moon,
  utensils: Utensils,
  gamepad: Gamepad2,
  gift: Gift,
} as const;

const SUBTAB_ITEMS: { key: VaultSubTab; label: string }[] = [
  { key: 'logs', label: '战报' },
  { key: 'cognitive', label: '系统认知' },
  { key: 'shop', label: '商城' },
  { key: 'settings', label: '设置' },
];

const TUTORIAL_STATUS_LABELS: Record<TutorialStatus, string> = {
  not_started: '未开启',
  in_progress: '进行中',
  completed: '已完成',
  skipped: '已跳过',
};

/** Tab 2：【档案与资产】—— Persona 极简高对比编排（战报 | 系统认知 | 商城 | 设置） */
export function VaultPanel({
  state,
  llmConfig,
  initialSubTab = 'logs',
  onVisitSubTab,
  onReplayTutorial,
  onSaveLLMConfig,
  onUpdateProfile,
  onAddMemory,
  onDeleteMemory,
  onRedeem,
  onAddReward,
  onDeleteReward,
  onSetPersona,
  onToggleSound,
  onExportBackup,
  onImportBackup,
  onResetAll,
}: VaultPanelProps) {
  const [subTab, setSubTab] = useState<VaultSubTab>(initialSubTab);
  const [toastNotice, setToastNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // 系统认知（隐藏档案微调 + 手动补充记忆）
  const [editingProfile, setEditingProfile] = useState(false);
  const [identity, setIdentity] = useState(state.profile.identity);
  const [mainline, setMainline] = useState(state.profile.currentMainline);
  const [weaknesses, setWeaknesses] = useState(state.profile.weaknesses);
  const [rhythm, setRhythm] = useState(state.profile.energyRhythm);
  const [newMemInput, setNewMemInput] = useState('');
  const [importSyncTick, setImportSyncTick] = useState(0);

  // 商城管理状态
  const [shopManage, setShopManage] = useState(false);
  const [showAddReward, setShowAddReward] = useState(false);
  const [rwTitle, setRwTitle] = useState('');
  const [rwDesc, setRwDesc] = useState('');
  const [rwCostInput, setRwCostInput] = useState('50');

  // LLM 接口配置表单
  const [baseUrl, setBaseUrl] = useState(llmConfig?.baseUrl ?? '');
  const [apiKey, setApiKey] = useState(llmConfig?.apiKey ?? '');
  const [model, setModel] = useState(llmConfig?.model ?? '');
  const [showKey, setShowKey] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setEditingProfile(false);
    setIdentity(state.profile.identity);
    setMainline(state.profile.currentMainline);
    setWeaknesses(state.profile.weaknesses);
    setRhythm(state.profile.energyRhythm);
  }, [
    state.hasBound,
    state.profile.updatedAt,
    state.profile.identity,
    state.profile.currentMainline,
    state.profile.weaknesses,
    state.profile.energyRhythm,
    importSyncTick,
  ]);

  useEffect(() => {
    if (!llmConfig) return;
    setBaseUrl(llmConfig.baseUrl);
    setApiKey(llmConfig.apiKey);
    setModel(llmConfig.model);
  }, [llmConfig]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!showAddReward) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAddReward(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showAddReward]);

  const showNotice = (ok: boolean, text: string) => {
    setToastNotice({ ok, text });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastNotice(null), 4000);
  };

  const handleSelectSubTab = (tab: VaultSubTab) => {
    setSubTab(tab);
    onVisitSubTab?.(tab);
  };

  const handleSaveProfile = () => {
    onUpdateProfile({
      identity: identity.trim(),
      currentMainline: mainline.trim(),
      weaknesses: weaknesses.trim(),
      energyRhythm: rhythm.trim(),
    });
    setEditingProfile(false);
    showNotice(true, '隐藏档案已校准');
  };

  const handleAddMemorySubmit = () => {
    if (!newMemInput.trim()) return;
    onAddMemory(newMemInput);
    setNewMemInput('');
  };

  const handleSaveLlm = () => {
    const next: LLMConfig = {
      baseUrl: baseUrl.trim(),
      apiKey: apiKey.trim(),
      model: model.trim(),
    };
    onSaveLLMConfig(next);
    showNotice(true, '大模型接口配置已保存到本地');
  };

  const handleTestLlm = async () => {
    const next: LLMConfig = {
      baseUrl: baseUrl.trim(),
      apiKey: apiKey.trim(),
      model: model.trim(),
    };
    onSaveLLMConfig(next);
    setTestingConn(true);
    const res = await testLLMConnection(next);
    setTestingConn(false);
    showNotice(res.ok, res.message);
  };

  const handleRedeemClick = (reward: ShopReward) => {
    const res = onRedeem(reward);
    if (!res.ok && res.errorMsg) {
      showNotice(false, res.errorMsg);
    }
  };

  const handleSaveReward = () => {
    if (!rwTitle.trim()) return;
    const parsedCost = Number(rwCostInput);
    const safeCost =
      rwCostInput.trim() && Number.isFinite(parsedCost)
        ? Math.min(9999, Math.max(5, Math.round(parsedCost)))
        : 20;
    onAddReward({
      title: rwTitle.trim(),
      description: rwDesc.trim() || '凭自律实力兑换的专属犒赏',
      cost: safeCost,
      iconName: 'gift',
    });
    setRwTitle('');
    setRwDesc('');
    setRwCostInput('50');
    setShowAddReward(false);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      const result = onImportBackup(content);
      if (result.ok) {
        setImportSyncTick((v) => v + 1);
      }
      showNotice(result.ok, result.message);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const groupedLogs = state.logs.reduce<Record<string, GrowthLogEntry[]>>(
    (acc, item) => {
      if (!acc[item.dateKey]) acc[item.dateKey] = [];
      acc[item.dateKey].push(item);
      return acc;
    },
    {},
  );
  const sortedDateKeys = Object.keys(groupedLogs).sort((a, b) =>
    a < b ? 1 : -1,
  );

  const narrative = state.profile.narrative;

  return (
    <div className="space-y-4 pb-8">
      {/* 顶部无框余额条 + 四栏极简分段导航 */}
      <section className="space-y-3 pt-1">
        <div className="flex items-baseline justify-between px-0.5">
          <span className="text-xs font-bold tracking-wider text-[#8E9099]">
            可用金库余额
          </span>
          <div className="flex items-baseline gap-1">
            <AnimatedNumber
              value={state.coins}
              className="font-mono text-2xl font-black leading-none tracking-tight text-[#FACC15]"
            />
            <span className="font-mono text-[11px] font-bold text-[#8E9099]">
              G
            </span>
          </div>
        </div>

        <div className="grid grid-cols-4 border-b border-[#23242A] bg-[#09090B]">
          {SUBTAB_ITEMS.map((item) => {
            const active = subTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                data-testid={`vault-subtab-${item.key}`}
                aria-selected={active}
                onClick={() => handleSelectSubTab(item.key)}
                className={`relative py-2.5 text-center text-xs tracking-[0.06em] whitespace-nowrap transition ${
                  active
                    ? 'font-black text-[#F4F4F0]'
                    : 'font-semibold text-[#8E9099] hover:text-[#F4F4F0]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-[2px] bg-[#E60012]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {toastNotice && (
        <div
          data-testid="vault-toast-notice"
          className={`animate-hud-pop min-w-0 border-l-[3px] bg-[#121317] px-3.5 py-2.5 text-xs font-bold text-[#F4F4F0] [overflow-wrap:anywhere] ${
            toastNotice.ok ? 'border-l-[#FACC15]' : 'border-l-[#E60012]'
          }`}
        >
          {toastNotice.text}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 1. 战报时间线（无框 border-l-2 排版，与主控裁决流视觉统一）             */}
      {/* ==================================================================== */}
      {subTab === 'logs' && (
        <section className="space-y-5">
          {sortedDateKeys.length === 0 ? (
            <div className="py-12 text-center">
              <History className="mx-auto mb-2.5 h-7 w-7 text-[#8E9099]" />
              <p className="text-sm font-black text-[#F4F4F0]">
                暂无成长战报记录
              </p>
              <p className="mt-1 text-xs text-[#8E9099]">
                回【系统主控】说一句你刚干完的事或接一条任务吧！
              </p>
            </div>
          ) : (
            sortedDateKeys.map((dateKey) => (
              <div key={dateKey} className="space-y-3">
                <div className="sticky top-[44px] z-20 flex items-center justify-between border-b border-[#23242A] bg-[#09090B] py-2">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 bg-[#E60012]"
                    />
                    <h4
                      data-testid={`vault-log-date-${dateKey}`}
                      className="font-mono text-xs font-black tracking-wider text-[#F4F4F0]"
                    >
                      {formatFriendlyDate(dateKey)}
                    </h4>
                  </div>
                  <span className="font-mono text-[11px] text-[#8E9099]">
                    （{groupedLogs[dateKey].length} 条）
                  </span>
                </div>

                <div className="space-y-3.5 pt-0.5">
                  {groupedLogs[dateKey].map((log) => {
                    const isLevel = log.type === 'levelup';
                    const isDebuff = log.type === 'debuff';
                    const isRedeem = log.type === 'redeem';
                    const accentBorder = isDebuff
                      ? 'border-l-[#E60012]'
                      : isLevel || log.isCrit || isRedeem
                        ? 'border-l-[#FACC15]'
                        : 'border-l-[#F4F4F0]';

                    return (
                      <div
                        key={log.id}
                        className={`border-l-2 ${accentBorder} py-0.5 pl-3`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-black text-[#F4F4F0] [overflow-wrap:anywhere]">
                                {log.title}
                              </span>
                              {log.isCrit && (
                                <span className="inline-flex -skew-x-12 bg-[#FACC15] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#09090B]">
                                  <span className="inline-block skew-x-12">
                                    暴击×2
                                  </span>
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px]">
                              {log.statChanges &&
                                STAT_KEYS.map((k) => {
                                  const delta = log.statChanges?.[k];
                                  if (!delta) return null;
                                  return (
                                    <span
                                      key={k}
                                      className={`font-bold tabular-nums ${
                                        delta > 0
                                          ? 'text-[#F4F4F0]'
                                          : 'text-[#E60012]'
                                      }`}
                                    >
                                      {STAT_META[k].name}{' '}
                                      {delta > 0 ? `+${delta}` : delta}
                                    </span>
                                  );
                                })}
                              {(log.coinChange ?? 0) !== 0 && (
                                <span
                                  className={`font-bold tabular-nums ${
                                    (log.coinChange ?? 0) > 0
                                      ? 'text-[#FACC15]'
                                      : 'text-[#8E9099]'
                                  }`}
                                >
                                  金币{' '}
                                  {(log.coinChange ?? 0) > 0
                                    ? `+${log.coinChange}`
                                    : log.coinChange}
                                </span>
                              )}
                            </div>
                          </div>

                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#8E9099]">
                            {formatTimeHM(log.timestamp)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* ==================================================================== */}
      {/* 2. 系统认知（无框 hairline 分段：剧本与五维 + 宿主画像 + 长期记忆）    */}
      {/* ==================================================================== */}
      {subTab === 'cognitive' && (
        <section className="space-y-6 pt-1">
          {/* 剧本档案与五维属性详解 */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-[#F4F4F0]">
                剧本档案与五维解析
              </h3>
              <span className="inline-flex -skew-x-12 bg-[#E60012] px-2.5 py-0.5 font-mono text-[10px] font-black tracking-wider text-[#F4F4F0]">
                <span className="inline-block skew-x-12">
                  {narrative.originLabel}
                </span>
              </span>
            </div>

            <div className="space-y-1 border-l-2 border-[#E60012] pl-3">
              <div className="text-sm font-black text-[#F4F4F0] [overflow-wrap:anywhere]">
                {narrative.storyActTitle}
              </div>
              <p className="text-xs leading-relaxed text-[#8E9099] [overflow-wrap:anywhere]">
                {narrative.openingHook}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 font-mono text-[11px]">
                <span>
                  <span className="text-[#8E9099]">主修天赋 · </span>
                  <span className="font-black text-[#E60012]">
                    {STAT_META[narrative.primaryAffinity].name}
                  </span>
                </span>
                <span>
                  <span className="text-[#8E9099]">副修天赋 · </span>
                  <span className="font-black text-[#FACC15]">
                    {STAT_META[narrative.secondaryAffinity].name}
                  </span>
                </span>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              {STAT_KEYS.map((k) => {
                const meta = STAT_META[k];
                const val = state.stats[k];
                const isPri = k === narrative.primaryAffinity;
                const isSec = k === narrative.secondaryAffinity;
                const tierPct =
                  val <= 0 ? 0 : val % 100 === 0 ? 100 : val % 100;

                return (
                  <div key={k} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span
                          className={`shrink-0 text-xs font-black ${
                            isPri
                              ? 'text-[#E60012]'
                              : isSec
                                ? 'text-[#FACC15]'
                                : 'text-[#F4F4F0]'
                          }`}
                        >
                          {meta.name}
                          {isPri ? '·主' : isSec ? '·副' : ''}
                        </span>
                        <span className="truncate text-[11px] text-[#8E9099]">
                          {meta.desc}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-black tabular-nums text-[#F4F4F0]">
                        {val}
                      </span>
                    </div>
                    <div className="h-[2px] w-full bg-[#23242A]">
                      <div
                        style={{ width: `${tierPct}%` }}
                        className={`h-full transition-all duration-300 ${
                          isPri
                            ? 'bg-[#E60012]'
                            : isSec
                              ? 'bg-[#FACC15]'
                              : 'bg-[#F4F4F0]'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 隐藏宿主画像与微调 */}
          <div className="space-y-3 border-t border-[#23242A] pt-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[#F4F4F0]">
                  系统记录的宿主画像
                </h3>
                <p className="mt-0.5 text-[11px] text-[#8E9099]">
                  不用手动填表，平时在首页说话系统会自动拼全并更新
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIdentity(state.profile.identity);
                  setMainline(state.profile.currentMainline);
                  setWeaknesses(state.profile.weaknesses);
                  setRhythm(state.profile.energyRhythm);
                  setEditingProfile((v) => !v);
                }}
                className="inline-flex shrink-0 items-center gap-1 border-b border-[#23242A] pb-0.5 text-xs font-bold text-[#F4F4F0] transition hover:border-[#E60012]"
              >
                <Edit3 className="h-3 w-3" />
                <span>{editingProfile ? '收起' : '微调'}</span>
              </button>
            </div>

            {editingProfile ? (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={identity}
                  onChange={(e) => setIdentity(e.target.value)}
                  placeholder="身份/专业背景"
                  className="w-full border-b border-[#23242A] bg-[#121317] px-3 py-2 text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                />
                <textarea
                  rows={2}
                  value={mainline}
                  onChange={(e) => setMainline(e.target.value)}
                  placeholder="当前核心主线 & DDL"
                  className="w-full resize-none border-b border-[#23242A] bg-[#121317] px-3 py-2 text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                />
                <input
                  type="text"
                  value={weaknesses}
                  onChange={(e) => setWeaknesses(e.target.value)}
                  placeholder="拖延触发器 / 重点盯防心魔"
                  className="w-full border-b border-[#23242A] bg-[#121317] px-3 py-2 text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                />
                <input
                  type="text"
                  value={rhythm}
                  onChange={(e) => setRhythm(e.target.value)}
                  placeholder="作息与高能低谷时段"
                  className="w-full border-b border-[#23242A] bg-[#121317] px-3 py-2 text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                />
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  className="w-full p-chamfer-sm bg-[#E60012] py-2.5 text-xs font-black tracking-wider text-[#F4F4F0] transition hover:bg-[#E60012]/90"
                >
                  保存校准
                </button>
              </div>
            ) : (
              <div className="space-y-2 border-l-2 border-[#23242A] pl-3 text-xs">
                <div className="[overflow-wrap:anywhere]">
                  <span className="font-bold text-[#FACC15]">当前主线：</span>
                  <span className="text-[#F4F4F0]">
                    {state.profile.currentMainline ||
                      '（暂未捕捉，在首页随口说说你在忙啥即可）'}
                  </span>
                </div>
                <div className="[overflow-wrap:anywhere]">
                  <span className="font-bold text-[#8E9099]">身份背景：</span>
                  <span className="text-[#F4F4F0]/90">
                    {state.profile.identity || '待捕捉'}
                  </span>
                </div>
                <div className="[overflow-wrap:anywhere]">
                  <span className="font-bold text-[#E60012]">拖延雷区：</span>
                  <span className="text-[#F4F4F0]/90">
                    {state.profile.weaknesses || '待捕捉'}
                  </span>
                </div>
                <div className="[overflow-wrap:anywhere]">
                  <span className="font-bold text-[#8E9099]">作息规律：</span>
                  <span className="text-[#F4F4F0]/90">
                    {state.profile.energyRhythm || '待捕捉'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* 长期行为规律记忆列表 */}
          <div className="space-y-3.5 border-t border-[#23242A] pt-5">
            <h3 className="text-sm font-black text-[#F4F4F0]">
              长期行为规律记忆（{state.profile.memories.length}）
            </h3>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={80}
                value={newMemInput}
                onChange={(e) => setNewMemInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddMemorySubmit();
                }}
                placeholder="手动补充一条让系统记住的规律..."
                className="min-w-0 flex-1 border-b border-[#23242A] bg-[#121317] px-3 py-2 text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
              />
              <button
                type="button"
                onClick={handleAddMemorySubmit}
                disabled={!newMemInput.trim()}
                className="shrink-0 bg-[#F4F4F0] px-3.5 py-2 text-xs font-black text-[#09090B] transition hover:bg-[#F4F4F0]/90 disabled:opacity-40"
              >
                记入
              </button>
            </div>

            {state.profile.memories.length === 0 ? (
              <p className="py-3 text-center text-xs text-[#8E9099]">
                暂无记忆条目
              </p>
            ) : (
              <div className="space-y-2.5 pt-1">
                {state.profile.memories.map((mem) => (
                  <div
                    key={mem.id}
                    className={`flex items-start justify-between gap-2.5 border-l-2 py-0.5 pl-3 text-xs ${
                      mem.source === 'ai'
                        ? 'border-l-[#E60012]'
                        : 'border-l-[#FACC15]'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-baseline gap-2">
                      <span
                        className={`shrink-0 font-mono text-[10px] font-black tracking-wider ${
                          mem.source === 'ai'
                            ? 'text-[#E60012]'
                            : 'text-[#FACC15]'
                        }`}
                      >
                        {mem.source === 'ai' ? 'AI洞察' : '宿主'}
                      </span>
                      <span className="leading-snug text-[#F4F4F0]/90 [overflow-wrap:anywhere]">
                        {mem.content}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(mem.id)}
                      className="shrink-0 p-0.5 text-[#8E9099] transition hover:text-[#E60012]"
                      aria-label="删除记忆"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ==================================================================== */}
      {/* 3. 系统商城（无框 divide-y 编辑态列表 + 裸色标图标）                   */}
      {/* ==================================================================== */}
      {subTab === 'shop' && (
        <section className="space-y-4 pt-1">
          <div className="border-l-2 border-[#FACC15] py-0.5 pl-3 text-[11px] leading-relaxed text-[#8E9099]">
            提示：不用翻商城，在首页直接说“想打1小时游戏”或“想喝杯奶茶”，系统会自动按难度报价并批条。
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#8E9099]">
              预设 / 自定义现实奖励货架
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddReward(true)}
                className="inline-flex items-center gap-1 border-l-2 border-l-[#FACC15] bg-[#121317] px-2.5 py-1 text-xs font-bold text-[#FACC15] transition hover:bg-[#FACC15] hover:text-[#09090B]"
              >
                <Plus className="h-3.5 w-3.5" />
                新增
              </button>
              <button
                type="button"
                onClick={() => setShopManage((v) => !v)}
                className={`px-2.5 py-1 text-xs font-bold transition ${
                  shopManage
                    ? 'bg-[#E60012] text-[#F4F4F0]'
                    : 'bg-[#121317] text-[#8E9099] hover:text-[#F4F4F0]'
                }`}
              >
                {shopManage ? '完成' : '管理'}
              </button>
            </div>
          </div>

          {state.shopRewards.length === 0 ? (
            <div className="border-t border-b border-[#23242A] py-10 text-center">
              <p className="text-sm font-black text-[#F4F4F0]">
                当前奖励货架为空
              </p>
              <p className="mt-1 text-xs text-[#8E9099]">
                点击上方【新增】上架你的自定义现实奖励，或在首页直接口述兑换
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#23242A] border-t border-b border-[#23242A]">
              {state.shopRewards.map((item) => {
              const Icon = REWARD_ICONS[item.iconName] ?? Gift;
              const canAfford = state.coins >= item.cost;

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#FACC15]" />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-sm font-black leading-snug text-[#F4F4F0] [overflow-wrap:anywhere]">
                        {item.title}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#8E9099] [overflow-wrap:anywhere]">
                        {item.description}
                      </div>
                      <div className="mt-1.5 inline-flex items-center gap-1 font-mono text-xs font-black tabular-nums text-[#FACC15]">
                        <Coins className="h-3.5 w-3.5" />
                        <span>{item.cost} 金币</span>
                      </div>
                    </div>
                  </div>

                  {shopManage ? (
                    <button
                      type="button"
                      onClick={() => onDeleteReward(item.id)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#121317] text-[#E60012] transition hover:bg-[#E60012] hover:text-[#F4F4F0]"
                      aria-label="删除奖励"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRedeemClick(item)}
                      className={`shrink-0 px-3.5 py-2 text-xs font-black transition active:translate-y-px ${
                        canAfford
                          ? 'p-chamfer-sm bg-[#FACC15] text-[#09090B] hover:bg-[#FACC15]/90'
                          : 'bg-[#121317] text-[#8E9099]'
                      }`}
                    >
                      {canAfford ? '立即兑换' : '金币不足'}
                    </button>
                  )}
                </div>
              );
            })}
            </div>
          )}
        </section>
      )}

      {/* ==================================================================== */}
      {/* 4. 系统设置（无框 hairline 5 组分割，彻底告别盒套盒）                  */}
      {/* ==================================================================== */}
      {subTab === 'settings' && (
        <section className="space-y-6 pt-1">
          {/* OpenAI 兼容接口配置 */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-[#F4F4F0]">
                大模型接口配置（OpenAI 兼容直连）
              </h3>
              <span className="shrink-0 font-mono text-[10px] text-[#8E9099]">
                仅存本地
              </span>
            </div>

            <div className="flex flex-wrap gap-x-3 gap-y-1.5 border-b border-[#23242A] pb-2">
              {LLM_PROVIDER_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setBaseUrl(p.baseUrl);
                    setModel(p.defaultModel);
                  }}
                  className={`pb-1 text-xs font-bold transition ${
                    baseUrl === p.baseUrl
                      ? 'border-b-2 border-[#E60012] text-[#F4F4F0]'
                      : 'text-[#8E9099] hover:text-[#F4F4F0]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#8E9099]">
                  Base URL
                </label>
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://open.bigmodel.cn/api/paas/v4"
                  className="w-full border-b border-[#23242A] bg-[#121317] px-3 py-2 font-mono text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#8E9099]">
                  API Key（导出战报 JSON 时自动隔离，绝不外泄）
                </label>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-..."
                    className="w-full border-b border-[#23242A] bg-[#121317] py-2 pr-9 pl-3 font-mono text-xs text-[#FACC15] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#8E9099] hover:text-[#F4F4F0]"
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#8E9099]">
                  模型名称 (Model)
                </label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="glm-4.7-flash"
                  className="w-full border-b border-[#23242A] bg-[#121317] px-3 py-2 font-mono text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleSaveLlm}
                className="flex items-center justify-center gap-1.5 bg-[#121317] py-2.5 text-xs font-black text-[#F4F4F0] transition hover:bg-[#23242A] active:translate-y-px"
              >
                <Check className="h-3.5 w-3.5" />
                <span>保存配置</span>
              </button>

              <button
                type="button"
                disabled={testingConn}
                onClick={handleTestLlm}
                className="flex items-center justify-center gap-1.5 p-chamfer-sm bg-[#E60012] py-2.5 text-xs font-black text-[#F4F4F0] transition hover:bg-[#E60012]/90 active:translate-y-px disabled:opacity-50"
              >
                {testingConn ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>连接测试中...</span>
                  </>
                ) : (
                  <span>保存并测试连通</span>
                )}
              </button>
            </div>
          </div>

          {/* 系统人格切换 */}
          <div className="border-t border-[#23242A] pt-5">
            <h3 className="mb-1 text-sm font-black text-[#F4F4F0]">
              系统人格风格
            </h3>
            <p className="mb-3 text-xs text-[#8E9099]">
              决定系统全权裁决与派单时的性格口吻
            </p>

            <div className="space-y-2">
              {(['cold', 'flatter', 'savage'] as PersonaType[]).map((pKey) => {
                const meta = PERSONA_META[pKey];
                const active = state.settings.persona === pKey;
                return (
                  <button
                    key={pKey}
                    type="button"
                    onClick={() => onSetPersona(pKey)}
                    className={`flex w-full items-center justify-between gap-3 border-l-[3px] px-3.5 py-2.5 text-left transition ${
                      active
                        ? 'border-l-[#E60012] bg-[#121317]'
                        : 'border-l-[#23242A] bg-transparent hover:border-l-[#8E9099]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-black text-[#F4F4F0]">
                          {meta.name}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-bold tracking-wider ${
                            active ? 'text-[#E60012]' : 'text-[#8E9099]'
                          }`}
                        >
                          {meta.shortTag}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#8E9099]">{meta.desc}</p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 ${
                        active ? 'bg-[#E60012]' : 'bg-[#23242A]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* 音效开关 */}
          <div className="flex items-center justify-between gap-3 border-t border-[#23242A] pt-5">
            <div className="flex items-center gap-3">
              {state.settings.soundEnabled ? (
                <Volume2 className="h-5 w-5 shrink-0 text-[#F4F4F0]" />
              ) : (
                <VolumeX className="h-5 w-5 shrink-0 text-[#8E9099]" />
              )}
              <div>
                <div className="text-sm font-black text-[#F4F4F0]">
                  系统提示音与暴击音效
                </div>
                <div className="text-xs text-[#8E9099]">
                  Web Audio 原生合成，离线可用
                </div>
              </div>
            </div>

            <button
              type="button"
              data-testid="settings-sound-toggle"
              aria-label="切换系统音效"
              aria-pressed={state.settings.soundEnabled}
              onClick={onToggleSound}
              className={`relative h-7 w-13 shrink-0 transition ${
                state.settings.soundEnabled ? 'bg-[#E60012]' : 'bg-[#121317]'
              }`}
            >
              <span
                className={`absolute top-1.5 h-4 w-4 bg-[#F4F4F0] transition-all ${
                  state.settings.soundEnabled ? 'left-7.5' : 'left-1.5'
                }`}
              />
            </button>
          </div>

          {/* 首日剧情引导状态与重播 */}
          <div className="flex items-center justify-between gap-3 border-t border-[#23242A] pt-5">
            <div className="min-w-0">
              <div className="text-sm font-black text-[#F4F4F0]">
                首日剧情引导教学
              </div>
              <div className="mt-0.5 text-xs text-[#8E9099]">
                当前状态：{TUTORIAL_STATUS_LABELS[state.tutorial.status]}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onReplayTutorial?.();
                showNotice(
                  true,
                  '已重新开启首日新手引导，切回【系统主控】即可体验',
                );
              }}
              className="shrink-0 border-l-2 border-l-[#E60012] bg-[#121317] px-3 py-2 text-xs font-bold text-[#F4F4F0] transition hover:bg-[#E60012]"
            >
              重播新手引导
            </button>
          </div>

          {/* 存档导出与导入 + 两步重置 */}
          <div className="border-t border-[#23242A] pt-5">
            <h3 className="mb-1 text-sm font-black text-[#F4F4F0]">
              存档备份与迁移（JSON）
            </h3>
            <p className="mb-3 text-xs text-[#8E9099]">
              包含五维点数、长期记忆、战报与动态流（不含 API Key）
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onExportBackup}
                className="flex items-center justify-center gap-1.5 bg-[#121317] py-3 text-xs font-black text-[#F4F4F0] transition hover:bg-[#23242A] active:translate-y-px"
              >
                <Download className="h-4 w-4" />
                <span>一键导出 JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 border-l-2 border-l-[#FACC15] bg-[#121317] py-3 text-xs font-black text-[#FACC15] transition hover:bg-[#FACC15] hover:text-[#09090B] active:translate-y-px"
              >
                <Upload className="h-4 w-4" />
                <span>导入恢复 JSON</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileImport}
                className="hidden"
              />
            </div>

            <div className="mt-5 border-t border-[#23242A]/60 pt-4">
              {!confirmReset ? (
                <button
                  type="button"
                  data-testid="settings-reset-btn"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8E9099] transition hover:text-[#E60012]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>重置系统进度（保留 API Key，重新绑定）</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-[#E60012] py-1 pl-3">
                  <span className="text-xs font-bold text-[#F4F4F0]">
                    确认清空当前进度并重新绑定？
                  </span>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="bg-[#121317] px-3 py-1.5 text-xs font-bold text-[#8E9099] transition hover:text-[#F4F4F0]"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      data-testid="settings-reset-confirm-btn"
                      onClick={() => {
                        setConfirmReset(false);
                        onResetAll();
                      }}
                      className="bg-[#E60012] px-3 py-1.5 text-xs font-black text-[#F4F4F0]"
                    >
                      确认重置
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 新增商城奖励弹窗 */}
      {showAddReward && (
        <div
          onClick={() => setShowAddReward(false)}
          className="fixed inset-0 z-[75] flex items-end justify-center bg-[#09090B]/90 sm:items-center sm:px-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="新增自定义现实奖励"
            onClick={(e) => e.stopPropagation()}
            className="animate-hud-pop max-h-[90dvh] w-full max-w-[440px] overflow-y-auto border border-[#23242A] border-l-[4px] border-l-[#FACC15] bg-[#121317] p-5"
          >
            <div className="mb-3.5 flex items-center justify-between">
              <h3 className="text-base font-black text-[#F4F4F0]">
                新增自定义现实奖励
              </h3>
              <button
                type="button"
                onClick={() => setShowAddReward(false)}
                aria-label="关闭新增奖励弹窗"
                className="p-1 text-[#8E9099] transition hover:text-[#F4F4F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                maxLength={28}
                value={rwTitle}
                onChange={(e) => setRwTitle(e.target.value)}
                placeholder="奖励名称（例如：看一场电影 / 买心仪外设）"
                className="w-full border-b border-[#23242A] bg-[#09090B] px-3.5 py-2.5 text-sm font-bold text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#FACC15]"
              />

              <input
                type="text"
                maxLength={50}
                value={rwDesc}
                onChange={(e) => setRwDesc(e.target.value)}
                placeholder="奖励说明（选填）"
                className="w-full border-b border-[#23242A] bg-[#09090B] px-3.5 py-2 text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#FACC15]"
              />

              <div>
                <div className="mb-1.5 text-xs font-bold text-[#8E9099]">
                  所需金币价格：
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[20, 30, 50, 80, 150].map((c) => {
                    const isSelected =
                      rwCostInput.trim() !== '' && Number(rwCostInput) === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setRwCostInput(String(c))}
                        className={`px-3 py-1.5 font-mono text-xs font-bold transition ${
                          isSelected
                            ? 'bg-[#FACC15] text-[#09090B]'
                            : 'bg-[#09090B] text-[#8E9099] hover:text-[#F4F4F0]'
                        }`}
                      >
                        {c} 金币
                      </button>
                    );
                  })}
                  <input
                    type="number"
                    min={5}
                    max={9999}
                    value={rwCostInput}
                    onChange={(e) => setRwCostInput(e.target.value)}
                    onBlur={() => {
                      const n = Number(rwCostInput);
                      if (!rwCostInput.trim() || !Number.isFinite(n)) {
                        setRwCostInput('20');
                      } else {
                        setRwCostInput(
                          String(Math.min(9999, Math.max(5, Math.round(n)))),
                        );
                      }
                    }}
                    className="w-20 border-b border-[#23242A] bg-[#09090B] px-2.5 py-1.5 font-mono text-xs font-bold text-[#FACC15] outline-none focus:border-[#FACC15]"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveReward}
                disabled={!rwTitle.trim()}
                className="mt-1 w-full p-chamfer-sm bg-[#FACC15] py-3 text-sm font-black tracking-wider text-[#09090B] transition hover:bg-[#FACC15]/90 disabled:opacity-40"
              >
                上架到系统商城
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
