import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Send, Zap } from 'lucide-react';

interface OneBoxInputProps {
  isJudging: boolean;
  placeholderHint?: string;
  onSubmit: (text: string) => Promise<boolean>;
}

/** 万能一句话指令框（单行极简底座，支持紧凑急救入口 + 同步防重入 + Web Speech 原生语音输入） */
export function OneBoxInput({
  isJudging,
  placeholderHint,
  onSubmit,
}: OneBoxInputProps) {
  const [text, setText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const submittingRef = useRef(false);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const handleSend = async (overrideText?: string) => {
    const payload = (overrideText ?? text).trim();
    if (!payload || isJudging || submittingRef.current) return;
    submittingRef.current = true;
    try {
      const ok = await onSubmit(payload);
      // 只有裁决成功才清空输入框，若接口报错保留原文方便重试
      if (ok && !overrideText) {
        setText('');
      }
    } finally {
      submittingRef.current = false;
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

  const resolvedPlaceholder =
    placeholderHint?.trim() || '说人话：干完啥 / 摸鱼急救 / 新DDL...';

  return (
    <div className="fixed inset-x-0 bottom-[52px] z-40 mx-auto w-full max-w-[520px] border-t border-[#23242A] bg-[#09090B] px-4 pt-2.5 pb-1.5 md:border-x md:border-x-[#23242A]">
      <div className="flex items-center gap-1 border border-[#23242A] bg-[#121317] p-1 transition focus-within:border-[#F4F4F0]">
        <button
          type="button"
          disabled={isJudging}
          onClick={() => handleSend('我快摆烂了，系统拉我一把')}
          title="摆烂急救"
          aria-label="摆烂急救"
          className="flex h-8 w-8 shrink-0 items-center justify-center text-[#8E9099] transition hover:text-[#E60012] active:translate-y-px disabled:opacity-40"
        >
          <Zap className="h-3.5 w-3.5" />
        </button>

        <input
          ref={inputRef}
          type="text"
          data-testid="onebox-input"
          disabled={isJudging}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder={resolvedPlaceholder}
          className="min-w-0 flex-1 bg-transparent px-1 py-1.5 text-sm font-medium text-[#F4F4F0] placeholder-[#8E9099] outline-none"
        />

        {speechSupported && (
          <button
            type="button"
            disabled={isJudging}
            onClick={toggleSpeech}
            title={isListening ? '停止听写' : '语音输入'}
            aria-label={isListening ? '停止听写' : '语音输入'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center transition ${
              isListening
                ? 'bg-[#E60012] text-[#F4F4F0]'
                : 'text-[#8E9099] hover:text-[#F4F4F0]'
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
          data-testid="onebox-submit-btn"
          disabled={!text.trim() || isJudging}
          onClick={() => handleSend()}
          aria-label="发送给系统裁决"
          className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#E60012] text-[#F4F4F0] transition hover:bg-[#E60012]/90 active:translate-y-px disabled:bg-[#23242A] disabled:text-[#8E9099]"
        >
          {isJudging ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}
