import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { LLMConfig } from '../types/system';
import { LLM_PROVIDER_PRESETS } from '../utils/llm';

interface BindingModalProps {
  defaultNickname: string;
  initialLlmConfig: LLMConfig;
  onConfirmBind: (params: {
    nickname: string;
    introText?: string;
    newLlmConfig?: LLMConfig;
  }) => Promise<void>;
}

/** 极简单屏觉醒弹窗：代号 + 一句话最近在忙啥（选填）+ 折叠可选免费 Key 配置 */
export function BindingModal({
  defaultNickname,
  initialLlmConfig,
  onConfirmBind,
}: BindingModalProps) {
  const [name, setName] = useState(defaultNickname);
  const [introText, setIntroText] = useState('');
  const [showKeyBox, setShowKeyBox] = useState(false);

  const [baseUrl, setBaseUrl] = useState(initialLlmConfig.baseUrl);
  const [apiKey, setApiKey] = useState(initialLlmConfig.apiKey);
  const [model, setModel] = useState(initialLlmConfig.model);
  const [showKey, setShowKey] = useState(false);

  const handleBind = async () => {
    await onConfirmBind({
      nickname: name,
      introText: introText.trim() || undefined,
      newLlmConfig: { baseUrl, apiKey, model },
    });
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#050811]/95 p-4 backdrop-blur-md">
      <div className="animate-hud-pop relative my-auto w-full max-w-[420px] overflow-hidden rounded-2xl border border-cyan-400/40 bg-gradient-to-b from-[#11192E] via-[#0B0F19] to-[#090D16] p-5 shadow-[0_0_50px_rgba(6,182,212,0.28)]">
        <div className="pointer-events-none absolute inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent animate-scan-beam" />

        <div className="mb-4 flex items-center justify-between border-b border-cyan-500/20 pb-3">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-widest text-cyan-400">
            <Cpu className="h-4 w-4 animate-pulse" />
            <span>LIFE-OS 2.0 // ONE-BOX</span>
          </div>
          <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
            全托管觉醒
          </span>
        </div>

        <div className="mb-4 space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-500/25 to-cyan-500/15">
            <Sparkles className="h-6 w-6 text-amber-400" />
          </div>
          <h1 className="bg-gradient-to-r from-amber-200 via-amber-400 to-cyan-300 bg-clip-text text-lg font-black text-transparent">
            《逆袭系统 · 灵魂绑定协议》
          </h1>
          <p className="text-xs leading-relaxed text-slate-300">
            “叮！检测到强烈的不甘与觉醒意愿，是否绑定《逆袭系统》？绑定后无需填表分类，你只管说人话，其余全由本系统裁决。”
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">
              宿主代号
            </label>
            <input
              type="text"
              maxLength={16}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="输入代号（如 Wesley）"
              className="w-full rounded-xl border border-cyan-500/30 bg-slate-900/90 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-amber-300">
              一句话说说你最近在忙啥 / 最头疼啥（选填）
            </label>
            <input
              type="text"
              maxLength={100}
              value={introText}
              onChange={(e) => setIntroText(e.target.value)}
              placeholder="如：EE大二，周五要交实验报告但总刷B站停不下来"
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400"
            />
          </div>

          {/* 可折叠免费 LLM Key 快速接入区 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/75">
            <button
              type="button"
              onClick={() => setShowKeyBox((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-bold text-cyan-300"
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" />
                接入免费大模型 Key（可选 · 默认智谱 glm-4.7-flash）
              </span>
              {showKeyBox ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showKeyBox && (
              <div className="space-y-2 border-t border-slate-800 p-3">
                <div className="flex flex-wrap gap-1.5">
                  {LLM_PROVIDER_PRESETS.slice(0, 4).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setBaseUrl(p.baseUrl);
                        setModel(p.defaultModel);
                      }}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                        baseUrl === p.baseUrl
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                          : 'border-slate-800 bg-slate-900 text-slate-400'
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
                  placeholder="Base URL"
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-[11px] text-slate-200 outline-none"
                />

                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="API Key（留空则先用离线智能规则）"
                    className="w-full rounded-lg border border-slate-800 bg-slate-900 py-1.5 pr-8 pl-2.5 font-mono text-[11px] text-amber-200 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400"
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
                  placeholder="Model（如 glm-4.7-flash）"
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-[11px] text-slate-200 outline-none"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleBind}
            className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-cyan-400 py-3.5 text-sm font-black text-slate-950 shadow-[0_0_24px_rgba(245,158,11,0.4)] transition active:scale-[0.98]"
          >
            <span className="pointer-events-none absolute inset-y-0 w-16 bg-white/40 animate-shimmer-sweep" />
            <Zap className="h-4 w-4 fill-slate-950" />
            <span>确认绑定 · 直接开躺</span>
          </button>
        </div>
      </div>
    </div>
  );
}
