import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { BindingModal } from './components/BindingModal';
import { BottomNav } from './components/BottomNav';
import { FloatingEffects } from './components/FloatingEffects';
import { OneBoxInput } from './components/OneBoxInput';
import { SystemBroadcastModal } from './components/SystemBroadcastModal';
import { SystemConsole } from './components/SystemConsole';
import { VaultPanel, type VaultSubTab } from './components/VaultPanel';
import { useLifeOS } from './hooks/useLifeOS';
import type { MainTab } from './types/system';
import { getCurrentTimeSlot, getMissionTimingStatus } from './utils/timeContext';

/** 《逆袭系统 · LifeOS》根容器（Persona 极简高对比编排架构） */
export function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('console');
  const [vaultSubTab, setVaultSubTab] = useState<VaultSubTab>('logs');
  const [clockTick, setClockTick] = useState(() => Date.now());

  const {
    state,
    llmConfig,
    hasLLMKey,
    broadcast,
    floatingItems,
    isJudging,
    isRefreshingFocus,
    aiErrorNotice,
    clearAiError,
    updateLLMConfig,
    bindSystem,
    updateNickname,
    updateHostProfile,
    addHostMemory,
    deleteHostMemory,
    submitOneBoxInput,
    refreshFocusMission,
    acceptFocusMission,
    toggleMissionPause,
    abandonActiveMission,
    completeActiveMission,
    confessOverdueMission,
    redeemShopReward,
    addCustomShopReward,
    deleteShopReward,
    setPersona,
    toggleSound,
    exportBackup,
    importBackupJson,
    resetAllData,
    dismissBroadcast,
    recordTutorialVisitVault,
    skipTutorial,
    replayTutorial,
    examplePrompts,
  } = useLifeOS();

  // 定时刷新顶栏时间感知状态与底部导航超时抓包红点
  useEffect(() => {
    const timer = setInterval(() => setClockTick(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const timeCtx = getCurrentTimeSlot(new Date(clockTick));
  const isOverdueTrap = state.activeMission
    ? getMissionTimingStatus(state.activeMission, clockTick).isOverdueTrap
    : false;

  const openVaultTab = (subTab: VaultSubTab = 'logs') => {
    clearAiError();
    setVaultSubTab(subTab);
    setActiveTab('vault');
    recordTutorialVisitVault(subTab);
  };

  const jumpToSettings = () => openVaultTab('settings');

  return (
    <div className="min-h-dvh w-full bg-[#09090B] text-[#F4F4F0]">
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[520px] flex-col bg-[#09090B] md:border-x md:border-[#23242A]">
        {/* 顶部极简 Persona 状态栏（锁定 44px 无框高度供档案页吸顶对齐） */}
        <header className="sticky top-0 z-40 flex h-[44px] shrink-0 items-center justify-between gap-2 bg-[#09090B] px-4">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="whitespace-nowrap font-mono text-[13px] font-black tracking-[0.18em] text-[#F4F4F0]">
              LIFEOS
            </span>
            <span className="font-mono text-sm font-black text-[#E60012]" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={jumpToSettings}
              title={hasLLMKey ? '智脑在线 · 点击设置接口' : '离线模式 · 点击接入 Key'}
              aria-label={hasLLMKey ? '智脑在线，点击设置接口' : '离线模式，点击接入 Key'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-none transition hover:bg-[#121317]"
            >
              <span
                className={`h-2 w-2 rounded-none ${
                  hasLLMKey ? 'bg-[#FACC15]' : 'bg-[#E60012]'
                }`}
              />
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-[#8E9099]">
              {timeCtx.clockText}
            </span>

            <button
              type="button"
              data-testid="header-sound-toggle"
              aria-label="切换系统音效"
              title="切换系统音效"
              aria-pressed={state.settings.soundEnabled}
              onClick={toggleSound}
              className="flex h-7 w-7 shrink-0 items-center justify-center text-[#8E9099] transition hover:text-[#F4F4F0] active:translate-y-px"
            >
              {state.settings.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#F4F4F0]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#8E9099]" />
              )}
            </button>
          </div>
        </header>

        {/* 主视图内容区 */}
        <main className="flex-1 px-4 pt-1 pb-16">
          {activeTab === 'console' ? (
            <SystemConsole
              state={state}
              hasLLMKey={hasLLMKey}
              isRefreshingFocus={isRefreshingFocus}
              aiErrorNotice={aiErrorNotice}
              onClearAiError={clearAiError}
              onUpdateNickname={updateNickname}
              onOpenSettings={jumpToSettings}
              onAcceptFocus={acceptFocusMission}
              onRefreshFocus={refreshFocusMission}
              onTogglePause={toggleMissionPause}
              onAbandonMission={abandonActiveMission}
              onCompleteMission={completeActiveMission}
              onConfessOverdue={confessOverdueMission}
              onSkipTutorial={skipTutorial}
            />
          ) : (
            <VaultPanel
              state={state}
              llmConfig={llmConfig}
              initialSubTab={vaultSubTab}
              onVisitSubTab={(tab) => {
                setVaultSubTab(tab);
                recordTutorialVisitVault(tab);
              }}
              onReplayTutorial={replayTutorial}
              onSaveLLMConfig={updateLLMConfig}
              onUpdateProfile={updateHostProfile}
              onAddMemory={addHostMemory}
              onDeleteMemory={deleteHostMemory}
              onRedeem={redeemShopReward}
              onAddReward={addCustomShopReward}
              onDeleteReward={deleteShopReward}
              onSetPersona={setPersona}
              onToggleSound={toggleSound}
              onExportBackup={exportBackup}
              onImportBackup={importBackupJson}
              onResetAll={() => {
                clearAiError();
                setVaultSubTab('logs');
                setActiveTab('console');
                resetAllData();
              }}
            />
          )}
        </main>

        {/* 仅在【系统主控】首页悬浮展示 One-Box 万能一句话指令框 */}
        {activeTab === 'console' && (
          <OneBoxInput
            isJudging={isJudging}
            placeholderHint={examplePrompts[0]}
            onSubmit={(text) => submitOneBoxInput(text)}
          />
        )}

        {/* 底部 2 宫格极简导航 */}
        <BottomNav
          activeTab={activeTab}
          hasActiveMission={Boolean(state.activeMission)}
          isOverdueTrap={isOverdueTrap}
          showTopBorder={activeTab !== 'console'}
          onChangeTab={(tab) => {
            if (tab === 'vault') {
              openVaultTab('logs');
              return;
            }
            clearAiError();
            setActiveTab('console');
          }}
        />
      </div>

      {/* 全局飘字特效层 */}
      <FloatingEffects items={floatingItems} />

      {/* 屏幕中央爽剧系统播报弹窗 */}
      <SystemBroadcastModal payload={broadcast} onClose={dismissBroadcast} />

      {/* 首次打开：觉醒绑定引导 */}
      {!state.hasBound && (
        <BindingModal
          defaultNickname={state.nickname}
          initialLlmConfig={llmConfig}
          onConfirmBind={async (payload) => {
            await bindSystem(payload);
            setVaultSubTab('logs');
            setActiveTab('console');
          }}
        />
      )}
    </div>
  );
}
export default App;
