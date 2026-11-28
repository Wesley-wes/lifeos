import { useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Send } from 'lucide-react';

interface OneBoxInputProps {
  isJudging: boolean;
  onSubmit: (text: string) => Promise<boolean>;
}

/** 万能一句话指令框（固定底部操作区，支持懒人快捷胶囊 + Web Speech 原生语音输入） */
export function OneBoxInput({ isJudging, onSubmit }: OneBoxInputProps) {
  const [text, setText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const handleSend = async (overrideText?: string) => {
    const payload = (overrideText ?? text).trim();
    if (!payload || isJudging) return;
    const ok = await onSubmit(payload);
    // 只有裁决成功才清空输入框，若接口报错保留原文方便重试
    if (ok && !overrideText) {
      setText('');
    }
  };

  const toggleSpeech = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechCtor =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const rec = new SpeechCtor();
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    rec.continuous = false;

    rec.onresult = (event) => {
      const len = event.results.length;
      if (len > 0) {
        const transcript = event.results[len - 1][0]?.transcript?.trim() ?? '';
        if (transcript) {
          setText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);

    recognitionRef.current = rec;
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-[60px] z-40 mx-auto w-full max-w-[480px] border-t border-cyan-500/20 bg-gradient-to-t from-[#080C17] via-[#0A101E]/96 to-[#0A101E]/88 px-3 pt-2 pb-2.5 backdrop-blur-xl">
      {/* 上排：3 个超懒快捷指令胶囊 */}
      <div className="mb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          disabled={isJudging}
          onClick={() => handleSend('正在摆烂刷手机，救我，给我一个最小破冰任务')}
          className="shrink-0 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] font-bold text-red-200 transition hover:bg-red-500/25 active:scale-95 disabled:opacity-50"
        >
          🔥 摆烂急救
        </button>

        <button
          type="button"
          disabled={isJudging}
          onClick={() => handleSend('有15分钟空档，给我安排一个具体推进任务')}
          className="shrink-0 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/25 active:scale-95 disabled:opacity-50"
        >
          ⏱️ 有空档
        </button>

        <button
          type="button"
          onClick={() => {
            setText((prev) => prev || '刚完成了');
            inputRef.current?.focus();
          }}
          className="shrink-0 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/25 active:scale-95"
        >
          ✅ 汇报刚干完的事
        </button>
      </div>

      {/* 下排：一体化万能指令输入条 */}
      <div className="flex items-center gap-1.5 rounded-2xl border border-cyan-500/35 bg-slate-950/90 p-1.5 shadow-[0_0_24px_rgba(6,182,212,0.16)] focus-within:border-amber-400/70">
        <input
          ref={inputRef}
          type="text"
          disabled={isJudging}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="只管说人话：干完啥 / 摸鱼了 / 想玩游戏 / 新DDL..."
          className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-xs font-medium text-white placeholder-slate-500 outline-none"
        />

        {speechSupported && (
          <button
            type="button"
            disabled={isJudging}
            onClick={toggleSpeech}
            title={isListening ? '停止听写' : '语音输入'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition ${
              isListening
                ? 'animate-pulse bg-red-500 text-white shadow-[0_0_14px_rgba(239,68,68,0.6)]'
                : 'text-slate-400 hover:bg-slate-800 hover:text-cyan-300'
            }`}
          >
            {isListening ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
        )}

        <button
          type="button"
          disabled={!text.trim() || isJudging}
          onClick={() => handleSend()}
          aria-label="发送给系统裁决"
          className="flex h-8 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-amber-400 to-cyan-400 text-slate-950 transition active:scale-95 disabled:opacity-40"
        >
          {isJudging ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}
