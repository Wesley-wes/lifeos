import type { MainTab } from '../types/system';

interface BottomNavProps {
  activeTab: MainTab;
  hasActiveMission: boolean;
  isOverdueTrap: boolean;
  showTopBorder?: boolean;
  onChangeTab: (tab: MainTab) => void;
}

const NAV_ITEMS: {
  key: MainTab;
  testId: string;
  label: string;
}[] = [
  {
    key: 'console',
    testId: 'nav-console',
    label: '系统主控',
  },
  {
    key: 'vault',
    testId: 'nav-vault',
    label: '档案与资产',
  },
];

/** 底部 2 宫格 Persona 极简纯排版导航栏（适配手机安全区，最大宽度 520px） */
export function BottomNav({
  activeTab,
  hasActiveMission,
  isOverdueTrap,
  showTopBorder = false,
  onChangeTab,
}: BottomNavProps) {
  return (
    <nav
      className={`fixed inset-x-0 bottom-0 z-50 mx-auto h-[52px] w-full max-w-[520px] bg-[#09090B] px-4 md:border-x md:border-x-[#23242A] ${
        showTopBorder ? 'border-t border-[#23242A]' : ''
      }`}
    >
      <div className="grid h-full grid-cols-2">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.key;

          return (
            <button
              key={item.key}
              type="button"
              data-testid={item.testId}
              aria-current={active ? 'page' : undefined}
              onClick={() => onChangeTab(item.key)}
              className={`relative flex h-full items-center justify-center gap-1.5 text-xs tracking-[0.08em] transition ${
                active
                  ? 'font-black text-[#F4F4F0]'
                  : 'font-semibold text-[#8E9099] hover:text-[#F4F4F0]'
              }`}
            >
              {item.key === 'console' && hasActiveMission && (
                <span
                  aria-hidden="true"
                  className={`h-[5px] w-[5px] shrink-0 rounded-none ${
                    isOverdueTrap ? 'bg-[#E60012]' : 'bg-[#FACC15]'
                  }`}
                />
              )}
              <span className="whitespace-nowrap">{item.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 left-1/2 h-[2px] w-10 -translate-x-1/2 bg-[#E60012]"
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
