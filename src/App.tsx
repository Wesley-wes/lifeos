import { useEffect, useState } from 'react';
import { Cpu, Volume2, VolumeX } from 'lucide-react';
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

/** 《逆袭系统 · LifeOS 2.0》极致躺平版根容器（One-Box 全托管架构） */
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

  const jumpToSettings = () => {
    setVaultSubTab('settings');
    setActiveTab('vault');
  };

  return (
    <div className="min-h-dvh w-full bg-[#060911]">
      <div className="hud-grid-bg relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col border-x border-cyan-500/15 shadow-[0_0_80px_rgba(0,0,0,0.85)]">
        {/* 顶部极简 HUD 状态栏 */}
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-cyan-500/15 bg-[#0B0F19]/88 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-500/15 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.28)]">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <h1 className="bg-gradient-to-r from-white via-cyan-200 to-amber-300 bg-clip-text text-sm font-black tracking-wider text-transparent">
                逆袭系统 · LifeOS
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
              {timeCtx.label} · {timeCtx.clockText}
            </span>

            <button
              type="button"
              onClick={toggleSound}
              className="flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-slate-300 transition hover:border-cyan-400/40"
              title="切换系统音效"
            >
              {state.settings.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-slate-500" />
              )}
            </button>
          </div>
        </header>

        {/* 主视图内容区 */}
        <main className="flex-1 px-3.5 pt-3 pb-16">
          {activeTab === 'console' ? (
            <SystemConsole
              state={state}
              hasLLMKey={hasLLMKey}
              isJudging={isJudging}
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
              onQuickSendExample={(txt) => submitOneBoxInput(txt)}
            />
          ) : (
            <VaultPanel
              state={state}
              llmConfig={llmConfig}
              initialSubTab={vaultSubTab}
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
              onResetAll={resetAllData}
            />
          )}
        </main>

        {/* 仅在【系统主控】首页悬浮展示 One-Box 万能一句话指令框 */}
        {activeTab === 'console' && (
          <OneBoxInput
            isJudging={isJudging}
            onSubmit={(text) => submitOneBoxInput(text)}
          />
        )}

        {/* 底部 2 宫格极简导航 */}
        <BottomNav
          activeTab={activeTab}
          hasActiveMission={Boolean(state.activeMission)}
          isOverdueTrap={isOverdueTrap}
          onChangeTab={(tab) => {
            clearAiError();
            if (tab === 'vault') setVaultSubTab('logs');
            setActiveTab(tab);
          }}
        />
      </div>

      {/* 全局飘字特效层 */}
      <FloatingEffects items={floatingItems} />

      {/* 屏幕中央爽剧系统播报弹窗 */}
      <SystemBroadcastModal payload={broadcast} onClose={dismissBroadcast} />

      {/* 首次打开：极简全托管觉醒引导 */}
      {!state.hasBound && (
        <BindingModal
          defaultNickname={state.nickname}
          initialLlmConfig={llmConfig}
          onConfirmBind={bindSystem}
        />
      )}
    </div>
  );
}
export default App;
