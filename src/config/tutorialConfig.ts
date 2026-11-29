import type {
  TutorialState,
  TutorialStatus,
  TutorialStepId,
} from '../types/system';

/** 首日剧情化新手引导有序动作步骤 */
export const TUTORIAL_ACTION_STEPS: TutorialStepId[] = [
  'ACCEPT_OR_FINISH_QUEST',
  'ONEBOX_ADJUDICATION',
  'INSPECT_GROWTH_FEEDBACK',
  'EXPLORE_VAULT',
];

/** 全部引导步骤（含完成终态） */
export const ALL_TUTORIAL_STEPS: TutorialStepId[] = [
  ...TUTORIAL_ACTION_STEPS,
  'COMPLETED',
];

export interface TutorialStepMeta {
  id: TutorialStepId;
  stepNumber: number;
  totalSteps: number;
  actBadge: string;
  title: string;
  storyCopy: string;
  goalHint: string;
  triggerHint: string;
}

export const TUTORIAL_STEPS_META: Record<TutorialStepId, TutorialStepMeta> = {
  ACCEPT_OR_FINISH_QUEST: {
    id: 'ACCEPT_OR_FINISH_QUEST',
    stepNumber: 1,
    totalSteps: 4,
    actBadge: 'DAY 1 // ACT 01',
    title: '第一幕：接令破冰',
    storyCopy:
      '系统已接入你的现实时间线，拖延阻力正在集结。别在脑海里空想宏大计划，先接下首日第一道焦点指令，打响逆袭第一枪。',
    goalHint: '在下方「当前系统指派」卡片点击【接令开干】启动首次限时倒计时。',
    triggerHint: '点击焦点任务卡片【接令开干】或完成当前进行中的任务即可推进。',
  },
  ONEBOX_ADJUDICATION: {
    id: 'ONEBOX_ADJUDICATION',
    stepNumber: 2,
    totalSteps: 4,
    actBadge: 'DAY 1 // ACT 02',
    title: '第二幕：一句话裁决',
    storyCopy:
      '本系统没有繁琐打卡表单。无论是战果汇报、坦白摸鱼还是请求急救派单，直接在底部 One-Box 输入框说人话，系统会当场裁决并改写面板。',
    goalHint: '在底部 One-Box 输入任意一句话并发送（或点一条快捷指令示例）。',
    triggerHint: '成功提交一次 One-Box 指令并获得系统裁决后自动进入下一幕。',
  },
  INSPECT_GROWTH_FEEDBACK: {
    id: 'INSPECT_GROWTH_FEEDBACK',
    stepNumber: 3,
    totalSteps: 4,
    actBadge: 'DAY 1 // ACT 03',
    title: '第三幕：核验成长反馈',
    storyCopy:
      '行动已在因果账本刻下印记！留意五维属性点数、金币赏金与中央播报弹窗——每一次现实推进都在实时拉高你的面板战力。',
    goalHint: '查阅并关闭系统结算播报弹窗，确认你的属性与动态流变化。',
    triggerHint: '关闭本次系统裁决播报弹窗（或前往档案面板巡检）后进入终幕。',
  },
  EXPLORE_VAULT: {
    id: 'EXPLORE_VAULT',
    stepNumber: 4,
    totalSteps: 4,
    actBadge: 'DAY 1 // ACT 04',
    title: '第四幕：档案与资产巡检',
    storyCopy:
      '真正的逆袭不止靠单点冲刺，还要盯紧战报时间线、系统记住的你的心魔规律，以及用挣来的金币兑换光明正大的现实犒赏。',
    goalHint: '点击底部导航栏【档案与资产】，巡检战报、系统认知或奖励商城。',
    triggerHint: '进入【档案与资产】页面即可完成首日主线全部新手引导。',
  },
  COMPLETED: {
    id: 'COMPLETED',
    stepNumber: 4,
    totalSteps: 4,
    actBadge: 'DAY 1 // CLEAR',
    title: '首日觉醒闭环完成',
    storyCopy:
      '首日主线引导已全部通关。从现在起，你已进入完全自由的常规逆袭模式，所有裁决与战报将持续为你累积实绩。',
    goalHint: '自由推进主线、随时向 One-Box 汇报战果或认罚止损。',
    triggerHint: '引导已完成并持久化保存。',
  },
};

export type TutorialEvent =
  | 'MISSION_ENGAGED'
  | 'ONEBOX_JUDGED_WITH_BROADCAST'
  | 'ONEBOX_JUDGED_NO_BROADCAST'
  | 'GROWTH_DISMISSED'
  | 'VAULT_VISITED';

/** 创建初始新手引导状态 */
export function createInitialTutorialState(
  status: TutorialStatus = 'not_started',
): TutorialState {
  return {
    status,
    currentStep: 'ACCEPT_OR_FINISH_QUEST',
    completedSteps: [],
  };
}

/** 创建已完成新手引导状态（用于完成引导或 v1–v3 老存档平滑迁移） */
export function createCompletedTutorialState(
  completedAt: number = Date.now(),
): TutorialState {
  return {
    status: 'completed',
    currentStep: 'COMPLETED',
    completedSteps: [...TUTORIAL_ACTION_STEPS],
    completedAt,
  };
}

function appendUniqueSteps(
  existing: TutorialStepId[],
  toAdd: TutorialStepId[],
): TutorialStepId[] {
  const set = new Set<TutorialStepId>(existing);
  for (const step of toAdd) {
    if (TUTORIAL_ACTION_STEPS.includes(step)) {
      set.add(step);
    }
  }
  return TUTORIAL_ACTION_STEPS.filter((step) => set.has(step));
}

/**
 * 首日剧情化新手引导纯函数状态转移表（防死锁设计）：
 * - Step 1 (`ACCEPT_OR_FINISH_QUEST`) + `MISSION_ENGAGED` -> Step 2 (`ONEBOX_ADJUDICATION`)
 * - Step 2 (`ONEBOX_ADJUDICATION`) + `ONEBOX_JUDGED_WITH_BROADCAST` -> Step 3 (`INSPECT_GROWTH_FEEDBACK`)
 * - Step 2 (`ONEBOX_ADJUDICATION`) + `ONEBOX_JUDGED_NO_BROADCAST` -> Step 4 (`EXPLORE_VAULT`), 同步记录 Step 2 & Step 3
 * - Step 3 (`INSPECT_GROWTH_FEEDBACK`) + `GROWTH_DISMISSED` -> Step 4 (`EXPLORE_VAULT`)
 * - Step 3 (`INSPECT_GROWTH_FEEDBACK`) + `VAULT_VISITED` -> `COMPLETED`（若直接切去档案页也不卡死）
 * - Step 4 (`EXPLORE_VAULT`) + `VAULT_VISITED` -> `COMPLETED`
 */
export function advanceTutorialState(
  tutorial: TutorialState,
  event: TutorialEvent,
): TutorialState {
  if (tutorial.status !== 'in_progress') {
    return tutorial;
  }

  switch (tutorial.currentStep) {
    case 'ACCEPT_OR_FINISH_QUEST': {
      if (event !== 'MISSION_ENGAGED') return tutorial;
      return {
        ...tutorial,
        currentStep: 'ONEBOX_ADJUDICATION',
        completedSteps: appendUniqueSteps(tutorial.completedSteps, [
          'ACCEPT_OR_FINISH_QUEST',
        ]),
      };
    }

    case 'ONEBOX_ADJUDICATION': {
      if (event === 'ONEBOX_JUDGED_WITH_BROADCAST') {
        return {
          ...tutorial,
          currentStep: 'INSPECT_GROWTH_FEEDBACK',
          completedSteps: appendUniqueSteps(tutorial.completedSteps, [
            'ONEBOX_ADJUDICATION',
          ]),
        };
      }
      if (event === 'ONEBOX_JUDGED_NO_BROADCAST') {
        return {
          ...tutorial,
          currentStep: 'EXPLORE_VAULT',
          completedSteps: appendUniqueSteps(tutorial.completedSteps, [
            'ONEBOX_ADJUDICATION',
            'INSPECT_GROWTH_FEEDBACK',
          ]),
        };
      }
      return tutorial;
    }

    case 'INSPECT_GROWTH_FEEDBACK': {
      if (event === 'GROWTH_DISMISSED') {
        return {
          ...tutorial,
          currentStep: 'EXPLORE_VAULT',
          completedSteps: appendUniqueSteps(tutorial.completedSteps, [
            'INSPECT_GROWTH_FEEDBACK',
          ]),
        };
      }
      if (event === 'VAULT_VISITED') {
        return {
          status: 'completed',
          currentStep: 'COMPLETED',
          completedSteps: appendUniqueSteps(tutorial.completedSteps, [
            'INSPECT_GROWTH_FEEDBACK',
            'EXPLORE_VAULT',
          ]),
          completedAt: Date.now(),
        };
      }
      return tutorial;
    }

    case 'EXPLORE_VAULT': {
      if (event !== 'VAULT_VISITED') return tutorial;
      return {
        status: 'completed',
        currentStep: 'COMPLETED',
        completedSteps: appendUniqueSteps(tutorial.completedSteps, [
          'EXPLORE_VAULT',
        ]),
        completedAt: Date.now(),
      };
    }

    case 'COMPLETED':
    default:
      return tutorial;
  }
}
