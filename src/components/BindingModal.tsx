import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react';
import {
  ORIGIN_ARCHETYPES,
  ORIGIN_ARCHETYPE_LIST,
  computeInitialStatsFromAffinity,
  resolveDistinctAffinities,
} from '../config/narrativeConfig';
import { PERSONA_META, STAT_KEYS, STAT_META } from '../config/systemConfig';
import type {
  BindSystemPayload,
  LLMConfig,
  OriginArchetypeId,
  PersonaType,
  StatAffinityId,
} from '../types/system';
import { LLM_PROVIDER_PRESETS } from '../utils/llm';

interface BindingModalProps {
  defaultNickname: string;
  initialLlmConfig: LLMConfig;
  onConfirmBind: (payload: BindSystemPayload) => Promise<void>;
}

const PERSONA_KEYS: PersonaType[] = ['cold', 'flatter', 'savage'];

/** 三步 Persona 灵魂觉醒向导（剧本与人格 -> 档案与天赋 -> 智脑接入与确认） */
export function BindingModal({
  defaultNickname,
  initialLlmConfig,
  onConfirmBind,
}: BindingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [originId, setOriginId] = useState<OriginArchetypeId>('campus_tech');
  const [customOriginLabel, setCustomOriginLabel] = useState('');
  const [persona, setPersona] = useState<PersonaType>('savage');

  const [name, setName] = useState(defaultNickname || '觉醒者');
  const [identity, setIdentity] = useState('');
  const [currentMainline, setCurrentMainline] = useState('');
  const [weaknesses, setWeaknesses] = useState('');

  const [primaryAffinity, setPrimaryAffinity] = useState<StatAffinityId>(
    ORIGIN_ARCHETYPES.campus_tech.defaultPrimaryAffinity,
  );
  const [secondaryAffinity, setSecondaryAffinity] = useState<StatAffinityId>(
    ORIGIN_ARCHETYPES.campus_tech.defaultSecondaryAffinity,
  );
  const [affinityTouched, setAffinityTouched] = useState(false);

  const [showKeyBox, setShowKeyBox] = useState(false);
  const [baseUrl, setBaseUrl] = useState(initialLlmConfig.baseUrl);
  const [apiKey, setApiKey] = useState(initialLlmConfig.apiKey);
  const [model, setModel] = useState(initialLlmConfig.model);
  const [showKey, setShowKey] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const preset = ORIGIN_ARCHETYPES[originId] ?? ORIGIN_ARCHETYPES.custom;
  const resolvedOriginLabel =
    originId === 'custom'
      ? customOriginLabel.trim() || preset.label
      : preset.label;
  const preview = computeInitialStatsFromAffinity(
    primaryAffinity,
    secondaryAffinity,
  );

  const handleSelectOrigin = (nextOrigin: OriginArchetypeId) => {
    setOriginId(nextOrigin);
    if (!affinityTouched) {
      const nextPreset = ORIGIN_ARCHETYPES[nextOrigin];
      const resolved = resolveDistinctAffinities(
        nextPreset.defaultPrimaryAffinity,
        nextPreset.defaultSecondaryAffinity,
      );
      setPrimaryAffinity(resolved.primary);
      setSecondaryAffinity(resolved.secondary);
    }
  };

  const handleSelectPrimary = (statKey: StatAffinityId) => {
    setAffinityTouched(true);
    setPrimaryAffinity(statKey);
    if (secondaryAffinity === statKey) {
      setSecondaryAffinity(
        resolveDistinctAffinities(statKey, secondaryAffinity).secondary,
      );
    }
  };

  const handleSelectSecondary = (statKey: StatAffinityId) => {
    if (statKey === primaryAffinity) return;
    setAffinityTouched(true);
    setSecondaryAffinity(statKey);
  };

  const handleBind = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await onConfirmBind({
        nickname: name.trim() || '觉醒者',
        persona,
        originId,
        customOriginLabel:
          originId === 'custom'
            ? customOriginLabel.trim() || undefined
            : undefined,
        identity: identity.trim(),
        currentMainline: currentMainline.trim(),
        weaknesses: weaknesses.trim(),
        primaryAffinity,
        secondaryAffinity,
        newLlmConfig: {
          baseUrl: baseUrl.trim(),
          apiKey: apiKey.trim(),
          model: model.trim(),
        },
      });
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#09090B]/95 p-4">
      <div
        data-testid="binding-modal"
        role="dialog"
        aria-modal="true"
        aria-label="灵魂契约绑定向导"
        className="animate-hud-pop relative max-h-[90dvh] w-full max-w-[460px] overflow-y-auto rounded-none border border-[#23242A] border-l-[4px] border-l-[#E60012] bg-[#121317] p-5 sm:px-6 sm:py-5"
      >
        {/* 顶部斜切角标 + 步数进度 */}
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex -skew-x-12 bg-[#E60012] px-2.5 py-0.5 font-mono text-[11px] font-black tracking-wider text-[#F4F4F0]">
            <span className="inline-block skew-x-12">LIFEOS // 灵魂契约</span>
          </span>
          <span
            data-testid="binding-step-indicator"
            className="font-mono text-[11px] font-bold tracking-widest tabular-nums text-[#8E9099]"
          >
            0{step} / 03
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-[2px] transition-colors ${
                idx <= step ? 'bg-[#E60012]' : 'bg-[#23242A]'
              }`}
            />
          ))}
        </div>

        {/* ================================================================ */}
        {/* STEP 1: 选择逆袭剧本与系统人格                                     */}
        {/* ================================================================ */}
        {step === 1 && (
          <div className="mt-5 space-y-5">
            <div>
              <h1 className="text-[18px] font-black leading-snug tracking-tight text-[#F4F4F0]">
                选择逆袭剧本与系统人格
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[#8E9099]">
                定下开局背景与系统裁决口吻，后续剧情与任务将据此推演。
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold tracking-wider text-[#8E9099]">
                开局剧本原型
              </div>
              <div className="space-y-1.5">
                {ORIGIN_ARCHETYPE_LIST.map((item) => {
                  const active = originId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`origin-option-${item.id}`}
                      onClick={() => handleSelectOrigin(item.id)}
                      className={`w-full border-l-[3px] px-3 py-2.5 text-left transition ${
                        active
                          ? 'border-l-[#E60012] bg-[#09090B] text-[#F4F4F0]'
                          : 'border-l-[#23242A] bg-[#09090B]/50 text-[#8E9099] hover:border-l-[#8E9099] hover:text-[#F4F4F0]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-black text-[#F4F4F0]">
                          {item.label}
                        </span>
                        <span
                          className={`shrink-0 font-mono text-[10px] font-bold tracking-wider ${
                            active ? 'text-[#E60012]' : 'text-[#8E9099]'
                          }`}
                        >
                          {item.shortTag}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#8E9099] [overflow-wrap:anywhere]">
                        {item.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>

              {originId === 'custom' && (
                <div className="pt-1">
                  <input
                    type="text"
                    data-testid="binding-custom-origin-input"
                    maxLength={24}
                    value={customOriginLabel}
                    onChange={(e) => setCustomOriginLabel(e.target.value)}
                    placeholder="输入自定义剧本（如：海归转码硬件工程师）"
                    className="w-full rounded-none border border-[#23242A] bg-[#09090B] px-3 py-2 text-xs text-[#F4F4F0] placeholder-[#8E9099]/70 outline-none focus:border-[#E60012]"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold tracking-wider text-[#8E9099]">
                系统人格口吻
              </div>
              <div className="grid grid-cols-3 gap-2">
                {PERSONA_KEYS.map((key) => {
                  const meta = PERSONA_META[key];
                  const active = persona === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      data-testid={`persona-option-${key}`}
                      onClick={() => setPersona(key)}
                      className={`border-t-2 px-2 py-2.5 text-center transition ${
                        active
                          ? 'border-t-[#E60012] bg-[#09090B] text-[#F4F4F0]'
                          : 'border-t-[#23242A] bg-[#09090B]/50 text-[#8E9099] hover:text-[#F4F4F0]'
                      }`}
                    >
                      <div className="whitespace-nowrap text-xs font-black">
                        {meta.name}
                      </div>
                      <div
                        className={`mt-0.5 font-mono text-[10px] tracking-wider ${
                          active ? 'text-[#FACC15]' : 'text-[#8E9099]'
                        }`}
                      >
                        {meta.shortTag}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              data-testid="binding-next-btn"
              onClick={() => setStep(2)}
              className="w-full p-chamfer-sm bg-[#E60012] py-3 text-sm font-black tracking-wider text-[#F4F4F0] transition hover:bg-[#E60012]/90 active:translate-y-px"
            >
              下一步 · 设定档案
            </button>
          </div>
        )}

        {/* ================================================================ */}
        {/* STEP 2: 现实档案、主副修天赋与 Lv.1 预览                          */}
        {/* ================================================================ */}
        {step === 2 && (
          <div className="mt-3.5 space-y-3">
            <div>
              <h2 className="text-[18px] font-black leading-snug tracking-tight text-[#F4F4F0]">
                现实档案与天赋倾向
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[#8E9099]">
                留空字段将按【{resolvedOriginLabel}】默认配置自动补全。
              </p>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold tracking-wider text-[#8E9099]">
                    宿主代号
                  </label>
                  <input
                    type="text"
                    data-testid="binding-nickname-input"
                    maxLength={16}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="默认「觉醒者」"
                    className="w-full rounded-none border border-[#23242A] bg-[#09090B] px-3 py-1.5 text-xs font-bold text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold tracking-wider text-[#8E9099]">
                    当前身份
                  </label>
                  <input
                    type="text"
                    data-testid="binding-identity-input"
                    maxLength={80}
                    value={identity}
                    onChange={(e) => setIdentity(e.target.value)}
                    placeholder={preset.defaultIdentity}
                    className="w-full rounded-none border border-[#23242A] bg-[#09090B] px-3 py-1.5 text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold tracking-wider text-[#8E9099]">
                  核心主线
                </label>
                <input
                  type="text"
                  data-testid="binding-mainline-input"
                  maxLength={120}
                  value={currentMainline}
                  onChange={(e) => setCurrentMainline(e.target.value)}
                  placeholder={preset.defaultMainline}
                  className="w-full rounded-none border border-[#23242A] bg-[#09090B] px-3 py-1.5 text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold tracking-wider text-[#8E9099]">
                  重点雷区
                </label>
                <input
                  type="text"
                  data-testid="binding-weaknesses-input"
                  maxLength={80}
                  value={weaknesses}
                  onChange={(e) => setWeaknesses(e.target.value)}
                  placeholder={preset.defaultWeaknesses}
                  className="w-full rounded-none border border-[#23242A] bg-[#09090B] px-3 py-1.5 text-xs text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                />
              </div>
            </div>

            {/* 主修 +8 / 副修 +4 选择 */}
            <div className="space-y-2 border-t border-[#23242A] pt-2.5">
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                  <span className="text-[#E60012]">主修天赋 · 开局 +8</span>
                  <span className="font-mono text-[#8E9099]">
                    {STAT_META[primaryAffinity].name}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {STAT_KEYS.map((k) => {
                    const active = primaryAffinity === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        data-testid={`primary-affinity-${k}`}
                        onClick={() => handleSelectPrimary(k)}
                        className={`py-1.5 text-xs font-bold whitespace-nowrap transition ${
                          active
                            ? 'bg-[#E60012] text-[#F4F4F0]'
                            : 'bg-[#09090B] text-[#8E9099] hover:text-[#F4F4F0]'
                        }`}
                      >
                        {STAT_META[k].name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                  <span className="text-[#FACC15]">副修天赋 · 开局 +4</span>
                  <span className="font-mono text-[#8E9099]">
                    {STAT_META[secondaryAffinity].name}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {STAT_KEYS.map((k) => {
                    const isPrimary = k === primaryAffinity;
                    const active = secondaryAffinity === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        data-testid={`secondary-affinity-${k}`}
                        disabled={isPrimary}
                        onClick={() => handleSelectSecondary(k)}
                        className={`py-1.5 text-xs font-bold whitespace-nowrap transition ${
                          isPrimary
                            ? 'cursor-not-allowed bg-[#09090B]/40 text-[#8E9099]/30'
                            : active
                              ? 'bg-[#FACC15] text-[#09090B]'
                              : 'bg-[#09090B] text-[#8E9099] hover:text-[#F4F4F0]'
                        }`}
                      >
                        {STAT_META[k].name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Lv.1 初始五维实时预览（无框分割线排版） */}
            <div className="border-t border-[#23242A] pt-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#8E9099]">
                  Lv.1 混沌路人 · 初始五维预览
                </span>
                <span className="font-mono font-bold tabular-nums text-[#F4F4F0]">
                  EXP {preview.totalExp}/100
                </span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-2 text-center">
                {STAT_KEYS.map((k) => {
                  const val = preview.stats[k];
                  const isPri = k === primaryAffinity;
                  const isSec = k === secondaryAffinity;
                  return (
                    <div key={k} className="flex flex-col items-center">
                      <span
                        className={`text-[11px] font-bold whitespace-nowrap ${
                          isPri
                            ? 'text-[#E60012]'
                            : isSec
                              ? 'text-[#FACC15]'
                              : 'text-[#8E9099]'
                        }`}
                      >
                        {STAT_META[k].name}
                      </span>
                      <span className="mt-0.5 font-mono text-sm font-black tabular-nums text-[#F4F4F0]">
                        {val}
                      </span>
                      <div className="mt-1 h-[2px] w-full bg-[#23242A]">
                        <div
                          style={{ width: `${Math.min(100, val * 5)}%` }}
                          className={`h-full ${
                            isPri
                              ? 'bg-[#E60012]'
                              : isSec
                                ? 'bg-[#FACC15]'
                                : 'bg-[#F4F4F0]/60'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-[auto_1fr] gap-2.5 pt-1">
              <button
                type="button"
                data-testid="binding-prev-btn"
                onClick={() => setStep(1)}
                className="bg-[#09090B] px-4 py-2.5 text-xs font-bold text-[#8E9099] transition hover:text-[#F4F4F0]"
              >
                上一步
              </button>
              <button
                type="button"
                data-testid="binding-next-btn"
                onClick={() => setStep(3)}
                className="p-chamfer-sm bg-[#E60012] py-2.5 text-sm font-black tracking-wider text-[#F4F4F0] transition hover:bg-[#E60012]/90 active:translate-y-px"
              >
                下一步 · 确认启程
              </button>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* STEP 3: 智脑接入与契约确认                                       */}
        {/* ================================================================ */}
        {step === 3 && (
          <div className="mt-5 space-y-5">
            <div>
              <h2 className="text-[18px] font-black leading-snug tracking-tight text-[#F4F4F0]">
                核对契约并接入智脑
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#8E9099]">
                未填写 API Key 将使用纯前端离线智能规则引擎立即启动。
              </p>
            </div>

            <div className="space-y-1.5 border-l-2 border-[#E60012] py-0.5 pl-3 text-xs">
              <div className="flex items-baseline gap-2">
                <span className="shrink-0 font-bold text-[#8E9099]">剧本</span>
                <span className="font-bold text-[#F4F4F0] [overflow-wrap:anywhere]">
                  {resolvedOriginLabel}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="shrink-0 font-bold text-[#8E9099]">人格</span>
                <span className="font-bold text-[#F4F4F0]">
                  {PERSONA_META[persona].name}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="shrink-0 font-bold text-[#8E9099]">代号</span>
                <span className="font-bold text-[#F4F4F0] [overflow-wrap:anywhere]">
                  {name.trim() || '觉醒者'}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="shrink-0 font-bold text-[#8E9099]">天赋</span>
                <span className="font-mono font-bold text-[#FACC15]">
                  {STAT_META[primaryAffinity].name} +8 /{' '}
                  {STAT_META[secondaryAffinity].name} +4
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="shrink-0 font-bold text-[#8E9099]">主线</span>
                <span className="text-[#F4F4F0]/90 [overflow-wrap:anywhere]">
                  {currentMainline.trim() || preset.defaultMainline}
                </span>
              </div>
            </div>

            {/* 可折叠免费 LLM Key 接入（无框分割线） */}
            <div className="border-t border-[#23242A] pt-3">
              <button
                type="button"
                onClick={() => setShowKeyBox((v) => !v)}
                className="flex w-full items-center justify-between gap-2 py-1 text-left text-xs font-bold text-[#F4F4F0]"
              >
                <span>接入免费大模型 API Key（可选 · 默认智谱 glm-4.7-flash）</span>
                {showKeyBox ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[#8E9099]" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#8E9099]" />
                )}
              </button>

              {!showKeyBox && (
                <p className="pt-1 text-[11px] leading-relaxed text-[#8E9099]">
                  留空 API Key 将以纯前端离线规则引擎立即启动，随时可在设置补填。
                </p>
              )}

              {showKeyBox && (
                <div className="mt-2.5 space-y-2 border-l-2 border-[#23242A] pl-3">
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {LLM_PROVIDER_PRESETS.slice(0, 4).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setBaseUrl(p.baseUrl);
                          setModel(p.defaultModel);
                        }}
                        className={`pb-0.5 text-[11px] font-bold transition ${
                          baseUrl === p.baseUrl
                            ? 'border-b-2 border-[#E60012] text-[#F4F4F0]'
                            : 'text-[#8E9099] hover:text-[#F4F4F0]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="Base URL（如 https://open.bigmodel.cn/api/paas/v4）"
                    className="w-full rounded-none border border-[#23242A] bg-[#09090B] px-2.5 py-1.5 font-mono text-[11px] text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                  />

                  <div className="relative">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder="sk-...（留空则先用离线智能规则）"
                      className="w-full rounded-none border border-[#23242A] bg-[#09090B] py-1.5 pr-8 pl-2.5 font-mono text-[11px] text-[#FACC15] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-[#8E9099] hover:text-[#F4F4F0]"
                    >
                      {showKey ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Model（默认 glm-4.7-flash）"
                    className="w-full rounded-none border border-[#23242A] bg-[#09090B] px-2.5 py-1.5 font-mono text-[11px] text-[#F4F4F0] placeholder-[#8E9099]/60 outline-none focus:border-[#F4F4F0]"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-[auto_1fr] gap-2.5">
              <button
                type="button"
                data-testid="binding-prev-btn"
                disabled={isSubmitting}
                onClick={() => setStep(2)}
                className="bg-[#09090B] px-4 py-3 text-xs font-bold text-[#8E9099] transition hover:text-[#F4F4F0] disabled:opacity-50"
              >
                上一步
              </button>
              <button
                type="button"
                data-testid="binding-submit-btn"
                disabled={isSubmitting}
                onClick={handleBind}
                className="p-chamfer-sm bg-[#E60012] py-3 text-sm font-black tracking-wider text-[#F4F4F0] transition hover:bg-[#E60012]/90 active:translate-y-px disabled:opacity-50"
              >
                {isSubmitting ? '契约写入中...' : '确认契约 · 开启逆袭'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
