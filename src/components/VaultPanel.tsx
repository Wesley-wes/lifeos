import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Coffee,
  Coins,
  Crown,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Gamepad2,
  Gift,
  History,
  KeyRound,
  Loader2,
  Moon,
  Plus,
  RotateCcw,
  Settings,
  ShoppingBag,
  Trash2,
  Tv,
  Upload,
  Utensils,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { PERSONA_META, STAT_KEYS, STAT_META } from '../config/systemConfig';
import type {
  GrowthLogEntry,
  HostProfile,
  LifeOSState,
  LLMConfig,
  PersonaType,
  ShopReward,
} from '../types/system';
import { LLM_PROVIDER_PRESETS, testLLMConnection } from '../utils/llm';
import { formatFriendlyDate, formatTimeHM } from '../utils/storage';
import { AnimatedNumber } from './AnimatedNumber';

export type VaultSubTab = 'logs' | 'cognitive' | 'shop' | 'settings';

interface VaultPanelProps {
  state: LifeOSState;
  llmConfig: LLMConfig;
  initialSubTab?: VaultSubTab;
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

/** Tab 2：【📜 档案与资产】—— 二线低频管理：战报 | 系统认知 | 商城 | 设置 */
export function VaultPanel({
  state,
  llmConfig,
  initialSubTab = 'logs',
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

  // 商城管理状态
  const [shopManage, setShopManage] = useState(false);
  const [showAddReward, setShowAddReward] = useState(false);
  const [rwTitle, setRwTitle] = useState('');
  const [rwDesc, setRwDesc] = useState('');
  const [rwCost, setRwCost] = useState(50);

  // LLM 接口配置表单
  const [baseUrl, setBaseUrl] = useState(llmConfig?.baseUrl ?? '');
  const [apiKey, setApiKey] = useState(llmConfig?.apiKey ?? '');
  const [model, setModel] = useState(llmConfig?.model ?? '');
  const [showKey, setShowKey] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (!llmConfig) return;
    setBaseUrl(llmConfig.baseUrl);
    setApiKey(llmConfig.apiKey);
    setModel(llmConfig.model);
  }, [llmConfig]);

  const showNotice = (ok: boolean, text: string) => {
    setToastNotice({ ok, text });
    setTimeout(() => setToastNotice(null), 4000);
  };

  const handleSaveProfile = () => {
    onUpdateProfile({
      identity: identity.trim(),
      currentMainline: mainline.trim(),
      weaknesses: weaknesses.trim(),
      energyRhythm: rhythm.trim(),
    });
    setEditingProfile(false);
    showNotice(true, '✅ 隐藏档案已校准！');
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
    showNotice(true, '✅ 大模型接口配置已保存到本地！');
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
    onAddReward({
      title: rwTitle.trim(),
      description: rwDesc.trim() || '凭自律实力兑换的专属犒赏',
      cost: Math.max(5, Math.round(rwCost)),
      iconName: 'gift',
    });
    setRwTitle('');
    setRwDesc('');
    setRwCost(50);
    setShowAddReward(false);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      const result = onImportBackup(content);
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

  return (
    <div className="space-y-4 pb-8">
      {/* 顶部金币概览与四合一紧凑分段导航 */}
      <header className="hud-card rounded-2xl p-3">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
            <Coins className="h-4 w-4 text-amber-400" />
            <span>可用金库余额</span>
          </div>
          <div className="font-mono text-lg font-black text-amber-300">
            <AnimatedNumber value={state.coins} suffix=" 金币" />
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-950/85 p-1">
          {(
            [
              { key: 'logs', label: '战报', icon: History },
              { key: 'cognitive', label: '系统认知', icon: Brain },
              { key: 'shop', label: '商城', icon: ShoppingBag },
              { key: 'settings', label: '设置', icon: Settings },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSubTab(item.key)}
                className={`flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-extrabold transition ${
                  active
                    ? 'bg-gradient-to-r from-cyan-500/25 to-amber-500/20 text-white ring-1 ring-cyan-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {toastNotice && (
        <div
          className={`animate-hud-pop rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
            toastNotice.ok
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
              : 'border-red-400/50 bg-red-500/15 text-red-200'
          }`}
        >
          {toastNotice.text}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 1. 战报时间线 */}
      {/* ==================================================================== */}
      {subTab === 'logs' && (
        <section className="space-y-4">
          {sortedDateKeys.length === 0 ? (
            <div className="hud-card rounded-2xl p-8 text-center">
              <History className="mx-auto mb-2 h-8 w-8 text-slate-600" />
              <p className="text-sm font-bold text-slate-300">暂无成长战报记录</p>
              <p className="mt-1 text-xs text-slate-500">
                回【系统主控】说一句你刚干完的事或接一条任务吧！
              </p>
            </div>
          ) : (
            sortedDateKeys.map((dateKey) => (
              <div key={dateKey} className="space-y-2">
                <div className="sticky top-0 z-10 flex items-center gap-2 bg-[#0B0F19]/90 py-1 backdrop-blur">
                  <span className="h-2 w-2 rounded-full bg-cyan-400" />
                  <h4 className="text-xs font-extrabold tracking-wide text-cyan-300">
                    {formatFriendlyDate(dateKey)}
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    （{groupedLogs[dateKey].length} 条）
                  </span>
                </div>

                <div className="relative ml-2 space-y-2 border-l border-slate-800 pl-4">
                  {groupedLogs[dateKey].map((log) => {
                    const isLevel = log.type === 'levelup';
                    const isDebuff = log.type === 'debuff';
                    const isRedeem = log.type === 'redeem';

                    return (
                      <div
                        key={log.id}
                        className={`relative rounded-xl border p-3 ${
                          isLevel
                            ? 'border-amber-400/50 bg-amber-500/10'
                            : isDebuff
                              ? 'border-red-500/35 bg-red-950/20'
                              : 'border-slate-800 bg-slate-900/75'
                        }`}
                      >
                        <span
                          className={`absolute -left-[21px] top-4 h-2.5 w-2.5 rounded-full ring-4 ring-[#0B0F19] ${
                            isLevel || log.isCrit
                              ? 'bg-amber-400'
                              : isDebuff
                                ? 'bg-red-500'
                                : isRedeem
                                  ? 'bg-purple-400'
                                  : 'bg-cyan-400'
                          }`}
                        />

                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isLevel && (
                                <Crown className="h-3.5 w-3.5 text-amber-400" />
                              )}
                              {isDebuff && (
                                <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                              )}
                              <span className="text-xs font-extrabold text-slate-100">
                                {log.title}
                              </span>
                              {log.isCrit && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                                  <Zap className="h-2.5 w-2.5 fill-amber-300" />
                                  暴击×2
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {log.statChanges &&
                                STAT_KEYS.map((k) => {
                                  const delta = log.statChanges?.[k];
                                  if (!delta) return null;
                                  return (
                                    <span
                                      key={k}
                                      className={`text-[11px] font-bold ${
                                        delta > 0 ? 'text-cyan-300' : 'text-red-400'
                                      }`}
                                    >
                                      {STAT_META[k].name}{' '}
                                      {delta > 0 ? `+${delta}` : delta}
                                    </span>
                                  );
                                })}
                              {(log.coinChange ?? 0) !== 0 && (
                                <span
                                  className={`text-[11px] font-bold ${
                                    (log.coinChange ?? 0) > 0
                                      ? 'text-amber-300'
                                      : 'text-purple-300'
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

                          <span className="shrink-0 font-mono text-[11px] text-slate-500">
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
      {/* 2. 系统认知（隐藏自动拼装档案 + 长期记忆库） */}
      {/* ==================================================================== */}
      {subTab === 'cognitive' && (
        <section className="space-y-4">
          <div className="hud-card rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white">
                  🧠 系统暗中记录的宿主画像
                </h3>
                <p className="text-[11px] text-slate-400">
                  不用手动填表，平时在首页随口说话 AI 会自动拼全并更新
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
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-bold text-cyan-300"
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
                  placeholder="身份/专业背景（如：EE大二，嵌入式与全栈开发）"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
                />
                <textarea
                  rows={2}
                  value={mainline}
                  onChange={(e) => setMainline(e.target.value)}
                  placeholder="当前核心主线 & DDL"
                  className="w-full resize-none rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                />
                <input
                  type="text"
                  value={weaknesses}
                  onChange={(e) => setWeaknesses(e.target.value)}
                  placeholder="拖延触发器 / 重点盯防心魔"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-rose-400"
                />
                <input
                  type="text"
                  value={rhythm}
                  onChange={(e) => setRhythm(e.target.value)}
                  placeholder="作息与高能低谷时段"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-amber-400 py-2 text-xs font-black text-slate-950"
                >
                  保存校准
                </button>
              </div>
            ) : (
              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/65 p-3 text-xs">
                <div>
                  <span className="font-bold text-amber-300">🎯 当前主线：</span>
                  <span className="text-slate-100">
                    {state.profile.currentMainline || '（暂未捕捉，在首页随口说说你在忙啥即可）'}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-cyan-300">🪪 身份背景：</span>
                  <span className="text-slate-300">
                    {state.profile.identity || '待捕捉'}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-rose-300">⚡ 拖延雷区：</span>
                  <span className="text-slate-300">
                    {state.profile.weaknesses || '待捕捉'}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-emerald-300">🕒 作息规律：</span>
                  <span className="text-slate-300">
                    {state.profile.energyRhythm || '待捕捉'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* 长期记忆列表 */}
          <div className="hud-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">
                🧬 长期行为规律记忆（{state.profile.memories.length}）
              </h3>
            </div>

            <div className="flex gap-1.5">
              <input
                type="text"
                maxLength={80}
                value={newMemInput}
                onChange={(e) => setNewMemInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddMemorySubmit();
                }}
                placeholder="手动补充一条让系统记住的规律..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                onClick={handleAddMemorySubmit}
                disabled={!newMemInput.trim()}
                className="rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-black text-slate-950 disabled:opacity-40"
              >
                记入
              </button>
            </div>

            {state.profile.memories.length === 0 ? (
              <p className="py-2 text-center text-xs text-slate-500">
                暂无记忆条目
              </p>
            ) : (
              <div className="space-y-1.5">
                {state.profile.memories.map((mem) => (
                  <div
                    key={mem.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 text-xs"
                  >
                    <div className="flex items-start gap-1.5">
                      <span
                        className={`mt-0.5 shrink-0 rounded px-1 py-0.2 text-[9px] font-extrabold ${
                          mem.source === 'ai'
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {mem.source === 'ai' ? 'AI洞察' : '宿主'}
                      </span>
                      <span className="leading-snug text-slate-200">
                        {mem.content}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(mem.id)}
                      className="shrink-0 p-0.5 text-slate-500 hover:text-red-400"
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
      {/* 3. 系统商城 */}
      {/* ==================================================================== */}
      {subTab === 'shop' && (
        <section className="space-y-3">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3 py-2 text-[11px] text-cyan-200">
            💡 提示：其实不用翻商城，在首页直接打字说“想打1小时游戏”或“想喝杯奶茶”，系统会自动按难度报价并批条！
          </div>

          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-400">
              预设 / 自定义现实奖励货架
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddReward(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300"
              >
                <Plus className="h-3.5 w-3.5" />
                新增
              </button>
              <button
                type="button"
                onClick={() => setShopManage((v) => !v)}
                className={`rounded-lg border px-2 py-1 text-xs font-bold ${
                  shopManage
                    ? 'border-red-400 bg-red-500/20 text-red-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400'
                }`}
              >
                {shopManage ? '完成' : '管理'}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {state.shopRewards.map((item) => {
              const Icon = REWARD_ICONS[item.iconName] ?? Gift;
              const canAfford = state.coins >= item.cost;

              return (
                <div
                  key={item.id}
                  className="hud-card flex items-center justify-between gap-3 rounded-xl p-3.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-extrabold text-white">
                        {item.title}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-400">
                        {item.description}
                      </div>
                      <div className="mt-1 inline-flex items-center gap-1 text-xs font-black text-amber-300">
                        <Coins className="h-3.5 w-3.5" />
                        <span>{item.cost} 金币</span>
                      </div>
                    </div>
                  </div>

                  {shopManage ? (
                    <button
                      type="button"
                      onClick={() => onDeleteReward(item.id)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-500/45 bg-red-500/15 text-red-400"
                      aria-label="删除奖励"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRedeemClick(item)}
                      className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-black transition active:scale-95 ${
                        canAfford
                          ? 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 shadow-[0_0_14px_rgba(245,158,11,0.3)]'
                          : 'border border-slate-700 bg-slate-900/80 text-slate-500'
                      }`}
                    >
                      {canAfford ? '立即兑换' : '金币不足'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ==================================================================== */}
      {/* 4. 系统设置 */}
      {/* ==================================================================== */}
      {subTab === 'settings' && (
        <section className="space-y-4">
          {/* OpenAI 兼容接口配置 */}
          <div className="hud-card space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-cyan-400" />
                <h3 className="text-sm font-black text-white">
                  🔌 大模型接口配置（OpenAI 兼容直连）
                </h3>
              </div>
              <span className="text-[10px] text-slate-500">仅存本地</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LLM_PROVIDER_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setBaseUrl(p.baseUrl);
                    setModel(p.defaultModel);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                    baseUrl === p.baseUrl
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  Base URL
                </label>
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://open.bigmodel.cn/api/paas/v4"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  API Key（导出战报 JSON 时自动隔离，绝不外泄）
                </label>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pr-9 pl-3 font-mono text-xs text-amber-200 outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-white"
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
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  模型名称 (Model)
                </label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="glm-4.7-flash"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleSaveLlm}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/20 py-2.5 text-xs font-extrabold text-cyan-200 transition active:scale-95"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>保存配置</span>
              </button>

              <button
                type="button"
                disabled={testingConn}
                onClick={handleTestLlm}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-cyan-400 py-2.5 text-xs font-black text-slate-950 transition active:scale-95 disabled:opacity-50"
              >
                {testingConn ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>连接测试中...</span>
                  </>
                ) : (
                  <>
                    <Zap className="h-4 w-4 fill-slate-950" />
                    <span>保存并测试连通</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 系统人格切换 */}
          <div className="hud-card rounded-2xl p-4">
            <h3 className="mb-1 text-sm font-black text-white">🎭 系统人格风格</h3>
            <p className="mb-3 text-xs text-slate-400">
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
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_0_16px_rgba(6,182,212,0.2)]'
                        : 'border-slate-800 bg-slate-900/75 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-white">
                          {meta.name}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                          {meta.badge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">{meta.desc}</p>
                    </div>
                    <div
                      className={`h-4 w-4 shrink-0 rounded-full border ${
                        active
                          ? 'border-cyan-300 bg-cyan-400'
                          : 'border-slate-600'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* 音效开关 */}
          <div className="hud-card flex items-center justify-between rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
                {state.settings.soundEnabled ? (
                  <Volume2 className="h-5 w-5" />
                ) : (
                  <VolumeX className="h-5 w-5 text-slate-500" />
                )}
              </div>
              <div>
                <div className="text-sm font-black text-white">系统提示音与暴击音效</div>
                <div className="text-xs text-slate-400">
                  Web Audio 原生合成，离线可用
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleSound}
              className={`relative h-7 w-13 rounded-full transition ${
                state.settings.soundEnabled ? 'bg-cyan-500' : 'bg-slate-700'
              }`}
              aria-label="切换系统音效"
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                  state.settings.soundEnabled ? 'left-7' : 'left-1'
                }`}
              />
            </button>
          </div>

          {/* 存档导出与导入 */}
          <div className="hud-card rounded-2xl p-4">
            <h3 className="mb-1 text-sm font-black text-white">
              💾 存档备份与迁移（JSON）
            </h3>
            <p className="mb-3 text-xs text-slate-400">
              包含五维点数、长期记忆、战报与动态流（不含 API Key）
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onExportBackup}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 py-3 text-xs font-extrabold text-cyan-200 transition active:scale-95"
              >
                <Download className="h-4 w-4" />
                <span>一键导出 JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 py-3 text-xs font-extrabold text-amber-200 transition active:scale-95"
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

            <div className="mt-4 border-t border-slate-800/80 pt-3">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-red-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>重置系统进度（保留 API Key，重新绑定）</span>
                </button>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-red-500/40 bg-red-950/30 p-2.5">
                  <span className="text-xs font-bold text-red-200">
                    确认清空当前进度并重新绑定？
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-300"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        onResetAll();
                      }}
                      className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white"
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
          className="fixed inset-0 z-[75] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-hud-pop w-full max-w-[440px] rounded-t-2xl border border-amber-400/45 bg-[#0E1424] p-5 sm:rounded-2xl"
          >
            <div className="mb-3.5 flex items-center justify-between">
              <h3 className="text-base font-black text-white">🎁 新增自定义现实奖励</h3>
              <button
                type="button"
                onClick={() => setShowAddReward(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-white"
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
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white placeholder-slate-500 outline-none focus:border-amber-400"
              />

              <input
                type="text"
                maxLength={50}
                value={rwDesc}
                onChange={(e) => setRwDesc(e.target.value)}
                placeholder="奖励说明（选填）"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400"
              />

              <div>
                <div className="mb-1.5 text-xs text-slate-400">所需金币价格：</div>
                <div className="flex flex-wrap items-center gap-2">
                  {[20, 30, 50, 80, 150].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setRwCost(c)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                        rwCost === c
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {c} 金币
                    </button>
                  ))}
                  <input
                    type="number"
                    min={5}
                    max={9999}
                    value={rwCost}
                    onChange={(e) => setRwCost(Number(e.target.value) || 10)}
                    className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-amber-300 outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveReward}
                disabled={!rwTitle.trim()}
                className="mt-1 w-full rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 py-3 text-sm font-black text-slate-950 disabled:opacity-40"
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
