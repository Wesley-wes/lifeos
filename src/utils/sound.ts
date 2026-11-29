// 原生 Web Audio API 系统音效合成器（零外部音频依赖，离线 100% 可用）

let sharedAudioCtx: AudioContext | null = null;

/** 获取并唤醒全局单例 AudioContext（兼容移动端 Safari/Chrome 自动播放策略） */
function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtxClass) return null;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtxClass();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/** 基础单音合成辅助函数：指定频率、起止时长、波形与音量包络 */
function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  peakGain = 0.18,
  endFreq?: number,
) {
  try {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // 忽略浏览器音频受限或设备异常
  }
}

/** 播放清脆短剧系统“叮！”提示音（双泛音水晶钟声） */
export function playSystemDing(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // 主清脆高频泛音 E6 -> B6
  playTone(ctx, 1318.5, 0, 0.14, 'sine', 0.16);
  playTone(ctx, 1975.5, 0.065, 0.42, 'sine', 0.2);
  // 叠加高八度微弱星芒泛音增加清透感
  playTone(ctx, 3951.1, 0.065, 0.28, 'triangle', 0.06);
}

/** 播放【⚡ 命运暴击】专属高燃音效（蓄力上扬 + 璀璨金色和弦） */
export function playCritSound(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // 快速蓄力电光扫频
  playTone(ctx, 523.25, 0, 0.11, 'triangle', 0.16, 1046.5);
  // 爆发双倍金光琶音 C6 - E6 - G6 - C7
  const notes = [1046.5, 1318.5, 1567.98, 2093.0];
  notes.forEach((freq, idx) => {
    playTone(ctx, freq, 0.08 + idx * 0.055, 0.42, 'sine', 0.18);
    playTone(ctx, freq * 1.5, 0.08 + idx * 0.055, 0.25, 'triangle', 0.06);
  });
}

/** 播放【境界突破 / 系统绑定觉醒】升级音效（恢弘上行琶音） */
export function playLevelUpSound(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
  fanfare.forEach((freq, idx) => {
    const isLast = idx === fanfare.length - 1;
    playTone(
      ctx,
      freq,
      idx * 0.075,
      isLast ? 0.65 : 0.24,
      isLast ? 'triangle' : 'sine',
      isLast ? 0.22 : 0.15,
    );
  });
  // 尾音叠加八度共鸣
  playTone(ctx, 2093.0, 0.38, 0.7, 'sine', 0.14);
}

/** 播放【雷达扫描命运】科技脉冲音效 */
export function playScanSound(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  playTone(ctx, 680, 0, 0.08, 'sine', 0.1, 960);
  playTone(ctx, 960, 0.09, 0.08, 'sine', 0.12, 1320);
  playTone(ctx, 1480, 0.18, 0.22, 'triangle', 0.14);
}

/** 播放【破戒 Debuff】红色警告低频脉冲音效 */
export function playWarningSound(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  playTone(ctx, 260, 0, 0.18, 'sawtooth', 0.11, 195);
  playTone(ctx, 220, 0.2, 0.28, 'sawtooth', 0.13, 155);
}

/** 播放【商城兑换成功】金币清脆悦耳音效 */
export function playCoinRedeemSound(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  playTone(ctx, 987.77, 0, 0.1, 'sine', 0.16); // B5
  playTone(ctx, 1318.5, 0.08, 0.36, 'sine', 0.2); // E6
  playTone(ctx, 1975.5, 0.16, 0.4, 'triangle', 0.12); // B6
}
