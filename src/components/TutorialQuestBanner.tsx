import {
  TUTORIAL_ACTION_STEPS,
  TUTORIAL_STEPS_META,
} from '../config/tutorialConfig';
import type { TutorialState, TutorialStepId } from '../types/system';

interface TutorialQuestBannerProps {
  tutorial: TutorialState;
  onSkipTutorial: () => void;
}

const SHORT_STEP_CUE: Record<TutorialStepId, string> = {
  ACCEPT_OR_FINISH_QUEST: '接下首道系统指令',
  ONEBOX_ADJUDICATION: '底部输入一句话裁决',
  INSPECT_GROWTH_FEEDBACK: '核验成长结算播报',
  EXPLORE_VAULT: '前往【档案与资产】巡检',
  COMPLETED: '首日引导完成',
};

/** 首日剧情化新手引导单行极简提示（不抢焦点卡视觉重心，完成后自动隐藏） */
export function TutorialQuestBanner({
  tutorial,
  onSkipTutorial,
}: TutorialQuestBannerProps) {
  if (
    tutorial.status !== 'in_progress' ||
    tutorial.currentStep === 'COMPLETED'
  ) {
    return null;
  }

  const meta =
    TUTORIAL_STEPS_META[tutorial.currentStep] ??
    TUTORIAL_STEPS_META.ACCEPT_OR_FINISH_QUEST;
  const cue = SHORT_STEP_CUE[tutorial.currentStep] ?? meta.title;

  return (
    <div
      data-testid="tutorial-banner"
      data-tutorial-step={tutorial.currentStep}
      title={meta.goalHint}
      className="flex items-center justify-between gap-3 border-l-2 border-[#E60012] pl-2.5 py-0.5"
    >
      <p className="min-w-0 truncate text-xs text-[#8E9099]">
        <span className="font-mono font-bold text-[#F4F4F0]">
          序章 {meta.stepNumber}/{TUTORIAL_ACTION_STEPS.length}
        </span>
        <span className="mx-1.5 text-[#8E9099]/70">·</span>
        <span>{cue}</span>
      </p>

      <button
        type="button"
        data-testid="tutorial-skip-btn"
        onClick={onSkipTutorial}
        className="shrink-0 text-[11px] font-medium text-[#8E9099] transition hover:text-[#F4F4F0]"
      >
        跳过
      </button>
    </div>
  );
}
