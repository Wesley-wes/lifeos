// 《逆袭系统 · LifeOS 2.0》全局类型定义（One-Box 全托管架构）

/** 五维属性键名 */
export type StatKey = 'INT' | 'CHA' | 'STR' | 'GOL' | 'WIL';

/** 五维属性分值映射 */
export type StatsMap = Record<StatKey, number>;

/** 部分属性变动映射（可正可负） */
export type StatDelta = Partial<Record<StatKey, number>>;

/** 底部两大极简导航 Tab：系统主控 | 档案与资产 */
export type MainTab = 'console' | 'vault';

/** 系统人格文案风格 */
export type PersonaType = 'cold' | 'flatter' | 'savage';

/** 时间感知时段分类 */
export type TimeSlotKey = 'lateNight' | 'morning' | 'midday' | 'afternoon' | 'evening';

/** 宿主初始出身/逆袭剧本原型 */
export type OriginArchetypeId =
  | 'campus_tech'
  | 'career_break'
  | 'creator_solo'
  | 'exam_sprint'
  | 'custom';

/** 宿主初始属性倾向（映射五维属性键） */
export type StatAffinityId = StatKey;

/** 宿主剧情人设与开篇爽剧档案 */
export interface NarrativeProfile {
  originId: OriginArchetypeId;
  originLabel: string;
  primaryAffinity: StatAffinityId;
  secondaryAffinity: StatAffinityId;
  openingHook: string;
  storyActTitle: string;
}

/** 首日剧情化新手引导步骤 ID */
export type TutorialStepId =
  | 'ACCEPT_OR_FINISH_QUEST'
  | 'ONEBOX_ADJUDICATION'
  | 'INSPECT_GROWTH_FEEDBACK'
  | 'EXPLORE_VAULT'
  | 'COMPLETED';

/** 新手引导总状态 */
export type TutorialStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'skipped';

/** 新手引导持久化状态 */
export interface TutorialState {
  status: TutorialStatus;
  currentStep: TutorialStepId;
  completedSteps: TutorialStepId[];
  completedAt?: number;
}

/** 多步灵魂绑定向导提交载荷 */
export interface BindSystemPayload {
  nickname: string;
  persona: PersonaType;
  originId: OriginArchetypeId;
  customOriginLabel?: string;
  identity: string;
  currentMainline: string;
  weaknesses: string;
  primaryAffinity: StatAffinityId;
  secondaryAffinity: StatAffinityId;
  newLlmConfig?: LLMConfig;
}

/** 开篇“人生逆袭”序章生成结果 */
export interface OnboardingGenesisResult {
  storyActTitle: string;
  openingHook: string;
  prologueLine: string;
  starterMission: FocusMission;
  initialMemory?: string;
  isAiGenerated: boolean;
}

/** 首页唯一焦点行动卡 / 限时指派任务结构 */
export interface FocusMission {
  id: string;
  title: string;
  /** 短剧系统口吻的行动指令 */
  dramaPrompt: string;
  /** 限时分钟数 */
  durationMinutes: number;
  rewards: StatDelta;
  coins: number;
  /** 时间段标签（如“深夜警戒”“清晨破局”） */
  timeTag?: string;
  isAiGenerated?: boolean;
}

/** 当前正在执行的倒计时任务（持久化至 localStorage，支持刷新/切后台超时抓包） */
export interface ActiveMission {
  mission: FocusMission;
  /** 接令启动时间戳（毫秒） */
  startedAt: number;
  /** 目标结束时间戳（毫秒），暂停时为 null */
  targetEndTime: number | null;
  /** 暂停时剩余秒数 */
  remainingSeconds: number;
  isPaused: boolean;
}

/** 万能一句话输入框（One-Box）裁决意图分类 */
export type VerdictIntent =
  | 'CLAIM_DONE'
  | 'CONFESS_DEBUFF'
  | 'REQUEST_QUEST'
  | 'REDEEM_REWARD'
  | 'UPDATE_CONTEXT'
  | 'CHITCHAT';

/** 系统裁决结构（AI 与本地离线路由统一输出契约） */
export interface SystemVerdict {
  intent: VerdictIntent;
  /** 系统对宿主的即时回复/裁决文案 */
  reply: string;
  /** 提炼后的简短行动标题（用于日志与弹窗展示） */
  actionTitle?: string;
  /** 是否属于克制冲动/反杀心魔的高含金量意志胜利 */
  isDemonSlay?: boolean;
  /** 五维属性增减（正数加分，负数扣分） */
  statDelta?: StatDelta;
  /** 金币奖励（正向/反杀时） */
  coins?: number;
  /** 兑换申请时的动态系统报价（REDEEM_REWARD 专用） */
  rewardCost?: number;
  /** 系统顺手下发的新限时任务（急救破冰 / 求助派单 / 赚赏金前置任务） */
  assignedMission?: Omit<FocusMission, 'id'> | null;
  /** 静默补全或更新的宿主隐藏档案字段 */
  profilePatch?: Partial<
    Pick<HostProfile, 'identity' | 'currentMainline' | 'weaknesses' | 'energyRhythm'>
  >;
  /** 提炼沉淀的长期行为规律记忆 */
  newMemories?: string[];
}

/** 首页 One-Box 裁决动态流单条记录 */
export interface FeedEntry {
  id: string;
  timestamp: number;
  userText: string;
  intent: VerdictIntent;
  reply: string;
  /** 执行结果联动徽章（如“学识 +8”“金币 +20”“🧠 沉淀记忆”） */
  badges: string[];
  isAi: boolean;
}

/** 系统商城兑换项结构 */
export interface ShopReward {
  id: string;
  title: string;
  description: string;
  cost: number;
  iconName: 'tv' | 'coffee' | 'moon' | 'utensils' | 'gamepad' | 'gift';
  isCustom?: boolean;
}

/** 成长日志记录类型 */
export type LogEntryType = 'quest' | 'sudden' | 'demon' | 'debuff' | 'redeem' | 'levelup';

/** 成长日志（战报时间线）单条结构 */
export interface GrowthLogEntry {
  id: string;
  timestamp: number;
  /** YYYY-MM-DD 本地日期键，用于分组展示 */
  dateKey: string;
  type: LogEntryType;
  title: string;
  statChanges?: StatDelta;
  coinChange?: number;
  isCrit?: boolean;
  newLevel?: number;
  newRealm?: string;
}

/** 系统设置项 */
export interface SystemSettings {
  persona: PersonaType;
  soundEnabled: boolean;
}

/** 宿主长期行为规律记忆条目（由系统自动沉淀或宿主手动校准） */
export interface HostMemoryItem {
  id: string;
  content: string;
  source: 'ai' | 'manual';
  createdAt: number;
}

/** 宿主隐藏深度画像（日常互动中自动拼装演进） */
export interface HostProfile {
  /** 真实身份/专业与技术栈背景 */
  identity: string;
  /** 当前核心主线目标与硬 DDL */
  currentMainline: string;
  /** 高频拖延触发器、逃避场景与短视心魔 */
  weaknesses: string;
  /** 作息习惯与高能/低谷精力特征 */
  energyRhythm: string;
  /** 长期行为记忆库 */
  memories: HostMemoryItem[];
  /** 剧情人设与开篇爽剧档案 */
  narrative: NarrativeProfile;
  /** 最近更新时间戳 */
  updatedAt: number;
}

/** 纯前端直连 OpenAI 兼容接口配置（独立存储，不随普通战报导出泄露 Key） */
export interface LLMConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

/** 完整存档数据结构（持久化至 localStorage & 支持 JSON 导入导出） */
export interface LifeOSState {
  version: number;
  hasBound: boolean;
  nickname: string;
  /** 宿主隐藏深度画像与长期记忆 */
  profile: HostProfile;
  /** 五维属性当前点数 */
  stats: StatsMap;
  /** 累计总经验（决定宿主等级与境界，每 100 升 1 级） */
  totalExp: number;
  /** 当前可用金币余额 */
  coins: number;
  /** 当前正在倒计时/等待验收的限时任务（支持刷新后超时抓包） */
  activeMission: ActiveMission | null;
  /** 首页当前推荐的唯一焦点行动卡 */
  focusMission: FocusMission | null;
  /** 首页 One-Box 裁决交互动态流 */
  feed: FeedEntry[];
  /** 商城商品列表 */
  shopRewards: ShopReward[];
  /** 成长战报日志（最新在前） */
  logs: GrowthLogEntry[];
  /** 系统设置 */
  settings: SystemSettings;
  /** 首日剧情化新手引导状态 */
  tutorial: TutorialState;
}

/** 中央爽剧播报弹窗载荷 */
export interface BroadcastPayload {
  id: string;
  variant: 'normal' | 'crit' | 'debuff' | 'redeem' | 'prologue';
  badgeText: string;
  questTitle: string;
  personaLine: string;
  /** 本次行动新增沉淀的长期记忆提示 */
  newMemoryNote?: string;
  statChanges?: StatDelta;
  coinChange?: number;
  expGain?: number;
  levelUpInfo?: {
    oldLevel: number;
    newLevel: number;
    newRealm: string;
  };
}

/** 屏幕飘字特效单条数据 */
export interface FloatingTextItem {
  id: string;
  text: string;
  color: string;
  offsetX: number;
  delayMs: number;
}
