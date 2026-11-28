import type { FloatingTextItem } from '../types/system';

interface FloatingEffectsProps {
  items: FloatingTextItem[];
}

/** 屏幕飘字特效层（展示“学识 +5”“⚡ 命运暴击 ×2！”等浮动数值） */
export function FloatingEffects({ items }: FloatingEffectsProps) {
  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[70] flex items-start justify-center overflow-hidden pt-16">
      <div className="relative h-40 w-full max-w-[440px]">
        {items.map((item, idx) => (
          <div
            key={item.id}
            style={{
              color: item.color,
              left: `calc(50% + ${item.offsetX}px)`,
              top: `${16 + (idx % 4) * 24}px`,
              animationDelay: `${item.delayMs}ms`,
              textShadow: `0 0 16px ${item.color}88, 0 2px 6px rgba(0,0,0,0.9)`,
            }}
            className="animate-float-up absolute -translate-x-1/2 whitespace-nowrap text-lg font-extrabold tracking-wide"
          >
            {item.text}
          </div>
        ))}
      </div>
    </div>
  );
}
