import { Archive, Zap } from 'lucide-react';
import type { MainTab } from '../types/system';

interface BottomNavProps {
  activeTab: MainTab;
  hasActiveMission: boolean;
  isOverdueTrap: boolean;
  onChangeTab: (tab: MainTab) => void;
}

const NAV_ITEMS: {
  key: MainTab;
  label: string;
  icon: typeof Zap;
  isHighlight?: boolean;
}[] = [
  { key: 'console', label: '系统主控', icon: Zap, isHighlight: true },
  { key: 'vault', label: '档案与资产', icon: Archive },
];

/** 底部 2 宫格极简 HUD 导航栏（适配手机安全区，居中最大宽度 480px） */
export function BottomNav({
  activeTab,
  hasActiveMission,
  isOverdueTrap,
  onChangeTab,
}: BottomNavProps) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 mx-auto h-[60px] w-full max-w-[480px] border-t border-cyan-500/25 bg-[#080C17]/96 px-3 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
      <div className="grid h-full grid-cols-2 gap-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onChangeTab(item.key)}
              className={`relative flex items-center justify-center gap-2 rounded-xl transition active:scale-95 ${
                active
                  ? item.isHighlight
                    ? 'border border-amber-400/35 bg-amber-500/15 text-amber-200'
                    : 'border border-cyan-400/35 bg-cyan-500/15 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {active && (
                <span
                  className={`absolute top-0 h-0.5 w-10 rounded-full ${
                    item.isHighlight ? 'bg-amber-400' : 'bg-cyan-400'
                  }`}
                />
              )}

              {item.key === 'console' && hasActiveMission && (
                <span
                  className={`h-2 w-2 rounded-full animate-ping ${
                    isOverdueTrap ? 'bg-red-500' : 'bg-emerald-400'
                  }`}
                />
              )}

              <Icon
                className={`h-4 w-4 ${
                  active && item.isHighlight
                    ? 'fill-amber-300/30 text-amber-300'
                    : ''
                }`}
              />
              <span className="text-xs font-black tracking-wide">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
