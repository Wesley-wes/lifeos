import type {
  FocusMission,
  PersonaType,
  ShopReward,
  StatKey,
  TimeSlotKey,
} from '../types/system';

// ============================================================================
// 【核心可调参数区】—— 如需调整数值平衡、暴击率、超时抓包阈值或键名，修改此处常量
// ============================================================================
export const SYSTEM_CONFIG = {
  /** 主存档本地存储键名（保持不变以无缝继承旧存档） */
  STORAGE_KEY: 'lifeos_duanjv_save_v1',
  /** LLM 接口配置独立存储键名（与战报存档分离，避免导出 JSON 泄露 Key） */
  LLM_STORAGE_KEY: 'lifeos_llm_config_v1',
  /** 存档数据结构版本号（v3：One-Box 全托管架构） */
  SAVE_VERSION: 3,
  /** 每升 1 级所需的累计总经验值 */
  EXP_PER_LEVEL: 100,
  /** 完成正向任务触发【⚡ 命运暴击】的概率（0.15 = 15%） */
  CRIT_RATE: 0.15,
  /** 触发命运暴击时的属性与金币翻倍倍率 */
  CRIT_MULTIPLIER: 2,
  /** 五维单项属性条每阶进度刻度 */
  STAT_BAR_STEP: 50,
  /** 倒计时归零后超过多少分钟触发“🚨 超时抓包审讯”（默认 3 分钟） */
  OVERDUE_TRAP_MINUTES: 3,
  /** 成长战报最大保留条数 */
  MAX_LOG_ENTRIES: 300,
  /** 宿主长期记忆最大保留条数 */
  MAX_MEMORIES: 30,
  /** 首页 One-Box 动态流最大保留条数 */
  MAX_FEED_ENTRIES: 30,
} as const;

/** 境界称号配置表（每 100 总经验升 1 级） */
export const REALM_TITLES: string[] = [
  '混沌路人',   // Lv.1 (0 - 99 EXP)
  '初醒凡人',   // Lv.2 (100 - 199 EXP)
  '破局者',     // Lv.3 (200 - 299 EXP)
  '人间清醒',   // Lv.4 (300 - 399 EXP)
  '维度掌控者', // Lv.5 (400 - 499 EXP)
  '气运执棋人', // Lv.6 (500 - 599 EXP)
  '超凡破壁者', // Lv.7 (600 - 699 EXP)
  '星海主宰',   // Lv.8 (700 - 799 EXP)
  '概念级神明', // Lv.9+
];

/** 根据总经验计算当前等级、境界称号与当前级内进度 */
export function getRealmInfo(totalExp: number) {
  const safeExp = Math.max(0, Math.floor(totalExp));
  const level = Math.floor(safeExp / SYSTEM_CONFIG.EXP_PER_LEVEL) + 1;
  const titleIndex = Math.min(level - 1, REALM_TITLES.length - 1);
  const title = REALM_TITLES[titleIndex];
  const currentLevelExp = safeExp % SYSTEM_CONFIG.EXP_PER_LEVEL;
  const progressPercent = (currentLevelExp / SYSTEM_CONFIG.EXP_PER_LEVEL) * 100;

  return {
    level,
    title,
    fullLabel: `Lv.${level} ${title}`,
    currentLevelExp,
    expNeeded: SYSTEM_CONFIG.EXP_PER_LEVEL,
    progressPercent,
  };
}

/** 五维属性视觉与文案元数据 */
export const STAT_META: Record<
  StatKey,
  {
    key: StatKey;
    name: string;
    code: string;
    colorHex: string;
    barGradient: string;
    badgeClass: string;
    desc: string;
  }
> = {
  INT: {
    key: 'INT',
    name: '学识',
    code: 'INT',
    colorHex: '#38BDF8',
    barGradient: 'from-blue-500 via-sky-400 to-cyan-300',
    badgeClass: 'text-sky-300 bg-sky-500/15 border-sky-400/30',
    desc: '硬核技术 · 课程推导 · 认知深度',
  },
  CHA: {
    key: 'CHA',
    name: '颜值',
    code: 'CHA',
    colorHex: '#E879F9',
    barGradient: 'from-fuchsia-500 via-pink-500 to-purple-300',
    badgeClass: 'text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-400/30',
    desc: '秩序环境 · 仪态精气神 · 表达气场',
  },
  STR: {
    key: 'STR',
    name: '体魄',
    code: 'STR',
    colorHex: '#34D399',
    barGradient: 'from-emerald-500 via-green-400 to-teal-300',
    badgeClass: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
    desc: '体能储备 · 睡眠防线 · 高压续航',
  },
  GOL: {
    key: 'GOL',
    name: '财富',
    code: 'GOL',
    colorHex: '#FBBF24',
    barGradient: 'from-amber-500 via-yellow-400 to-amber-200',
    badgeClass: 'text-amber-300 bg-amber-500/15 border-amber-400/30',
    desc: '可交付产出 · 项目筹码 · 资金纪律',
  },
  WIL: {
    key: 'WIL',
    name: '意志',
    code: 'WIL',
    colorHex: '#F87171',
    barGradient: 'from-red-500 via-rose-500 to-orange-400',
    badgeClass: 'text-rose-300 bg-rose-500/15 border-rose-400/30',
    desc: '逆风破冰 · 抗拒逃避 · 极限执行',
  },
};

export const STAT_KEYS: StatKey[] = ['INT', 'CHA', 'STR', 'GOL', 'WIL'];

/** 三种系统人格配置与离线兜底文案库 */
export const PERSONA_META: Record<
  PersonaType,
  {
    key: PersonaType;
    name: string;
    badge: string;
    desc: string;
    promptInstruction: string;
    scanHeader: string;
    normalLines: string[];
    critLines: string[];
    debuffLines: string[];
    redeemLines: string[];
  }
> = {
  cold: {
    key: 'cold',
    name: '高冷机械型',
    badge: '🤖 绝对理性',
    desc: '零废话高维智脑，直击症结，用事实与因果说话。',
    promptInstruction:
      '语气冷静、锋利、克制、零废话，像高维战术智脑。不灌鸡汤，直接点破因果与执行要点。',
    scanHeader: '【因果律战术锁定】',
    normalLines: [
      '节点执行确认。真实产出永远比焦虑空想更有力量。',
      '主线推进已记录。保持当前节奏，继续蚕食剩余阻力。',
    ],
    critLines: ['【高维超频结算】执行果断，本轮属性与赏金翻倍入账！'],
    debuffLines: ['【系统红牌警告】逃避只会让死线债务利滚利，立刻止损！'],
    redeemLines: ['【物资核销完毕】用真实产出换取的休整，准许无负担享用。'],
  },
  flatter: {
    key: 'flatter',
    name: '狗腿吹捧型',
    badge: '🐶 狂热统子',
    desc: '爽剧金牌辅助统子，情绪价值拉满但绝不糊弄正事。',
    promptInstruction:
      '语气像系统流爽剧里狂热崇拜宿主的金牌统子哥，热血、捧场、给足即时爽感，但裁决依然客观且行动必须硬核具体。',
    scanHeader: '【叮！统子为您锁定破局神技】',
    normalLines: [
      '成了！我就知道宿主一旦动手根本没人拦得住，这波推进太稳了！',
      '漂亮！别人还在对着死线发抖，宿主大人已经把硬骨头啃下来一块了！',
    ],
    critLines: [
      '【卧槽！双倍命运暴击！】宿主这执行力连天道都看爽了，双倍奖励直接塞满！',
    ],
    debuffLines: [
      '【宿主快醒醒！】这波心魔偷袭虽然扣了分，但敢诚实认罚就是反杀的开始！',
    ],
    redeemLines: ['【恭请宿主享乐！】真刀真枪干出来的金币，玩得理直气壮！'],
  },
  savage: {
    key: 'savage',
    name: '毒舌督促型',
    badge: '🌶️ 毒舌教官',
    desc: '一眼看穿假努力与拖延借口，专治眼高手低与半途而废。',
    promptInstruction:
      '语气犀利毒舌、一针见血、不留情面，专门戳穿宿主的逃避借口和假努力，但给出的下一步方案极其务实可执行。',
    scanHeader: '【少找借口，接令执行】',
    normalLines: [
      '总算动真格了？记住刚才动手有多顺，下次别再对着屏幕空耗半小时！',
      '勉强过关。刚推进一点别急着开香槟，趁热把下一个节点顺手拿下！',
    ],
    critLines: ['【暴击×2！】看清楚了，只要你敢正面硬刚，运气都会往你脸上撞！'],
    debuffLines: [
      '【扣分执行！】逃避的时候爽吗？死线可不会因为你刷视频往后退一秒，立刻起来补救！',
    ],
    redeemLines: ['【准许放风】凭本事挣的金币痛快花，歇够了准时回来干正事！'],
  },
};

/** 随机抽取对应人格下的一条离线兜底台词 */
export function pickPersonaLine(
  persona: PersonaType,
  type: 'normal' | 'crit' | 'debuff' | 'redeem',
): string {
  const meta = PERSONA_META[persona];
  const pool =
    type === 'crit'
      ? meta.critLines
      : type === 'debuff'
        ? meta.debuffLines
        : type === 'redeem'
          ? meta.redeemLines
          : meta.normalLines;
  return pool[Math.floor(Math.random() * pool.length)];
}

// ============================================================================
// 【时间感知离线焦点兜底池】—— 断网/未配 Key 时按当前真实时间段精准指派唯一焦点行动
// ============================================================================
export type FallbackMissionPoolKey = TimeSlotKey | 'rescue';

export const TIME_FALLBACK_MISSIONS: Record<
  FallbackMissionPoolKey,
  Omit<FocusMission, 'id'>[]
> = {
  morning: [
    {
      title: '清晨强攻：锁死当前主线最难模块 25 分钟',
      dramaPrompt:
        '趁刚醒不久皮质醇和意志力还在峰值，别碰新闻流和杂活！打开你的核心工程/课程，25 分钟只啃当前最硬的一步！',
      durationMinutes: 25,
      rewards: { INT: 7, GOL: 6, WIL: 4 },
      coins: 22,
      timeTag: '清晨破局',
    },
    {
      title: '10 分钟列清今日唯一必须交付的 1 个结果',
      dramaPrompt:
        '别列 10 条虚假待办感动自己！只写下今天睡前必须跑通或交差的 1 个硬结果，并把相关文件直接置顶打开！',
      durationMinutes: 10,
      rewards: { WIL: 5, GOL: 5 },
      coins: 15,
      timeTag: '清晨破局',
    },
  ],
  midday: [
    {
      title: '15 分钟碎片清扫：闭环一个低脑力子项',
      dramaPrompt:
        '午间切换间隙最容易溜走！挑一个 15 分钟内能彻底收尾的小事项（回复关键消息/整理实验数据/补完一段注释），一刀切掉！',
      durationMinutes: 15,
      rewards: { GOL: 5, INT: 3, WIL: 3 },
      coins: 15,
      timeTag: '午间间隙',
    },
    {
      title: '合上屏幕复述刚推进的逻辑骨架',
      dramaPrompt:
        '用 10 分钟不看参考答案或源码，在草稿纸上还原上午卡住点的解决链路，确认你是真掌握了还是在假努力！',
      durationMinutes: 10,
      rewards: { INT: 6, WIL: 3 },
      coins: 14,
      timeTag: '午间间隙',
    },
  ],
  afternoon: [
    {
      title: '35 分钟高能攻坚：做出肉眼可见的工程/学业推进',
      dramaPrompt:
        '下午主战场时间，立刻把手机扣到视线外！盯死一个具体验收目标（跑通一组参数/写出两页推导或实稿），35 分钟全力推平！',
      durationMinutes: 35,
      rewards: { INT: 8, GOL: 8, WIL: 5 },
      coins: 28,
      timeTag: '午后主战',
    },
    {
      title: '30 分钟高强度体能训练清零精神内耗',
      dramaPrompt:
        '如果脑子开始发木转不动，立刻去跑一组力量或有氧 30 分钟，用泵血感清空焦虑，晚上才能满血再战！',
      durationMinutes: 30,
      rewards: { STR: 9, WIL: 4, CHA: 3 },
      coins: 24,
      timeTag: '午后主战',
    },
  ],
  evening: [
    {
      title: '晚间黄金窗口：收割今天剩余主线节点',
      dramaPrompt:
        '白天欠下的进度晚上正是抢回来的最好时机！锁死 25 分钟零切屏，把今天最重要那件事推到至少能提交/可运行的状态！',
      durationMinutes: 25,
      rewards: { GOL: 7, INT: 6, WIL: 5 },
      coins: 24,
      timeTag: '晚间收割',
    },
    {
      title: '15 分钟精准排雷：死磕一个没搞懂的底层报错',
      dramaPrompt:
        '别跳过红字假装看不见！打开日志或报错栈，15 分钟内只做最小复现与根因定位，彻底拔掉这根刺！',
      durationMinutes: 15,
      rewards: { INT: 7, WIL: 4 },
      coins: 18,
      timeTag: '晚间收割',
    },
  ],
  lateNight: [
    {
      title: '深夜 8 分钟极简收尾，随后立刻断屏保睡眠',
      dramaPrompt:
        '已经到深夜警戒线！别再假装要肝通宵然后变成刷手机到两点。花 8 分钟保存现场并写下明早第一步，倒计时一停立刻去睡！',
      durationMinutes: 8,
      rewards: { WIL: 6, STR: 5, GOL: 3 },
      coins: 18,
      timeTag: '深夜警戒',
    },
    {
      title: '立即关灯上床：克制报复性熬夜刷屏冲动',
      dramaPrompt:
        '此时多刷的每一分钟都是在透支明天的智商和体魄！把手机扔到伸手够不到的地方充电，5 分钟内洗漱躺下！',
      durationMinutes: 5,
      rewards: { STR: 6, WIL: 7, CHA: 2 },
      coins: 18,
      timeTag: '深夜警戒',
    },
  ],
  rescue: [
    {
      title: '5 分钟零阻力破冰：只定位问题现场',
      dramaPrompt:
        '停下自我厌恶也别再划屏幕了！不要求你今天做完，现在倒计时 5 分钟，只打开那个逃避的工程/文档把卡点第一行写出来就算反杀！',
      durationMinutes: 5,
      rewards: { WIL: 7, INT: 3 },
      coins: 16,
      timeTag: '紧急破冰',
    },
    {
      title: '物理切断信息流 + 10 分钟单点推进',
      dramaPrompt:
        '把手机扣远、关掉无关网页标签页！接下来 10 分钟只做这一件事里最小的那一块，哪怕只跑通一个函数或写完一段提纲！',
      durationMinutes: 10,
      rewards: { WIL: 8, GOL: 4 },
      coins: 18,
      timeTag: '紧急破冰',
    },
  ],
};

// ============================================================================
// 【内置系统商城奖励列表】
// ============================================================================
export const INITIAL_SHOP_REWARDS: ShopReward[] = [
  {
    id: 'rw-1',
    title: '无负罪感打游戏 / 看番 1 小时',
    description: '硬仗打完后的光明正大娱乐时间，零焦虑彻底放松',
    cost: 30,
    iconName: 'gamepad',
  },
  {
    id: 'rw-2',
    title: '冰美式 / 快乐饮品犒赏券',
    description: '拿下关键节点，请自己喝一杯充能',
    cost: 40,
    iconName: 'coffee',
  },
  {
    id: 'rw-3',
    title: '周末关闹钟睡到自然醒豁免券',
    description: '高强度冲刺后的满格回血休整',
    cost: 55,
    iconName: 'moon',
  },
  {
    id: 'rw-4',
    title: '搓一顿好的大餐 / 烤肉火锅',
    description: '阶段性硬核里程碑达成庆功宴',
    cost: 80,
    iconName: 'utensils',
  },
  {
    id: 'rw-5',
    title: '心仪开发板 / 外设装备拔草基金',
    description: '用持续自律积攒战力升级装备库',
    cost: 180,
    iconName: 'gift',
  },
];
