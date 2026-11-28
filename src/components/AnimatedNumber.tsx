import { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  className?: string;
  prefix?: string;
  suffix?: string;
}

/** 数值跳动动画组件：当目标数值变化时平滑滚动并伴随微缩放脉冲 */
export function AnimatedNumber({
  value,
  className = '',
  prefix = '',
  suffix = '',
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const [pulsing, setPulsing] = useState(false);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    if (startVal === endVal) return;

    prevRef.current = endVal;
    setPulsing(true);
    const pulseTimer = setTimeout(() => setPulsing(false), 380);

    const duration = 420;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      // easeOutExpo 缓动曲线，前快后稳更具爽感
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = Math.round(startVal + (endVal - startVal) * eased);
      setDisplayValue(current);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(pulseTimer);
    };
  }, [value]);

  return (
    <span
      className={`inline-block tabular-nums transition-transform duration-300 ${
        pulsing ? 'scale-120 brightness-125' : 'scale-100'
      } ${className}`}
    >
      {prefix}
      {displayValue}
      {suffix}
    </span>
  );
}
