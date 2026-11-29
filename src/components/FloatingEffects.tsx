import type { FloatingTextItem } from '../types/system';

interface FloatingEffectsProps {
  items: FloatingTextItem[];
}

/** 将飘字颜色严格收口为 Persona 三原色（#F4F4F0 / #E60012 / #FACC15） */
function normalizePersonaFloatColor(rawColor: string): string {
  const c = rawColor.trim().toUpperCase();
  if (c === '#E60012' || c === '#EF4444' || c === '#F87171') {
    return '#E60012';
  }
  if (c === '#FACC15' || c === '#FBBF24' || c === '#F59E0B') {
    return '#FACC15';
  }
  return '#F4F4F0';
}

/** 屏幕飘字特效层（扁平硬偏移阴影描边，与 520px 主专栏对齐） */
export function FloatingEffects({ items }: FloatingEffectsProps) {
  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[60] flex items-start justify-center overflow-hidden pt-16">
      <div className="relative h-40 w-full max-w-[520px]">
        {items.map((item, idx) => (
          <div
            key={item.id}
            style={{
              color: normalizePersonaFloatColor(item.color),
              left: `calc(50% + ${item.offsetX}px)`,
              top: `${16 + (idx % 4) * 24}px`,
              animationDelay: `${item.delayMs}ms`,
              textShadow: '2px 2px 0 #09090B',
            }}
            className="animate-float-up absolute -translate-x-1/2 whitespace-nowrap font-mono text-lg font-black tracking-wide"
          >
            {item.text}
          </div>
        ))}
      </div>
    </div>
  );
}
