import type {
  BindSystemPayload,
  FocusMission,
  LifeOSState,
  NarrativeProfile,
  OnboardingGenesisResult,
  OriginArchetypeId,
  PersonaType,
  StatAffinityId,
  StatDelta,
  StatsMap,
} from '../types/system';
import {
  PERSONA_META,
  STAT_KEYS,
  STAT_META,
  type FallbackMissionPoolKey,
} from './systemConfig';

export const INITIAL_STAT_BASE = 2;
export const PRIMARY_AFFINITY_BONUS = 8;
export const SECONDARY_AFFINITY_BONUS = 4;

/** 出身剧本专属任务模板（供首日破局与后续常规派单使用） */
export interface OriginMissionTemplate extends Omit<FocusMission, 'id'> {
  isStarter?: boolean;
  originTags?: OriginArchetypeId[];
  slotTags?: FallbackMissionPoolKey[];
}

export interface OriginArchetypePreset {
  id: OriginArchetypeId;
  label: string;
  shortTag: string;
  tagline: string;
  storyActTitle: string;
  defaultPrimaryAffinity: StatAffinityId;
  defaultSecondaryAffinity: StatAffinityId;
  defaultIdentity: string;
  defaultMainline: string;
  defaultWeaknesses: string;
  examplePrompts: string[];
  starterMissions: OriginMissionTemplate[];
  ongoingMissions: OriginMissionTemplate[];
}

export const ORIGIN_ARCHETYPES: Record<OriginArchetypeId, OriginArchetypePreset> = {
  campus_tech: {
    id: 'campus_tech',
    label: '校园极客 / 实验室突围',
    shortTag: 'LAB · TECH',
    tagline: '从报错与拖延废墟里杀出硬核工程作品，用可运行的结果说话。',
    storyActTitle: '第一幕：实验室破壁日',
    defaultPrimaryAffinity: 'INT',
    defaultSecondaryAffinity: 'WIL',
    defaultIdentity: '高校理工科 / 实验室与工程研发',
    defaultMainline: '跑通当前核心工程模块与课程硬核交付',
    defaultWeaknesses: '深夜刷视频逃避底层报错与长文档',
    examplePrompts: [
      '刚调通了电机的 PWM 闭环，折腾了好久',
      '完了又刷了 40 分钟短视频，实验报告一字没动',
      '忍住没点夜宵，把明早要交的代码先提交了',
    ],
    starterMissions: [
      {
        title: '20 分钟核心工程单点破冰',
        dramaPrompt:
          '先别想着一次改完整个项目！打开最关键的源码或实验文件，20 分钟只打通当前卡住的 1 个最小模块或报错点！',
        durationMinutes: 20,
        rewards: { INT: 7, WIL: 4, GOL: 3 },
        coins: 20,
        timeTag: '首日破局',
        isStarter: true,
        originTags: ['campus_tech'],
        slotTags: ['morning', 'afternoon', 'evening'],
      },
      {
        title: '12 分钟实验现场建档与最小复现',
        dramaPrompt:
          '把散落的截图、串口输出和待排查问题整理成 3 条可执行条目，直接定位今天必须拿下的那一步！',
        durationMinutes: 12,
        rewards: { INT: 5, WIL: 5, GOL: 2 },
        coins: 16,
        timeTag: '首日破局',
        isStarter: true,
        originTags: ['campus_tech'],
        slotTags: ['midday', 'lateNight', 'rescue'],
      },
    ],
    ongoingMissions: [
      {
        title: '25 分钟死磕核心报错：定位根因并验证修复',
        dramaPrompt:
          '别靠猜改代码！开启最小复现、盯紧输入输出变量，25 分钟内彻底拔掉最烦人的那个 Bug！',
        durationMinutes: 25,
        rewards: { INT: 8, WIL: 4, GOL: 3 },
        coins: 22,
        timeTag: '极客攻坚',
        originTags: ['campus_tech'],
        slotTags: ['morning', 'afternoon', 'evening'],
      },
      {
        title: '15 分钟文档沉淀：写清原理与踩坑记录',
        dramaPrompt:
          '跑通不记录等于白跑。用 15 分钟把核心接线/接口约束和踩过的坑写进 README 或实验报告草稿！',
        durationMinutes: 15,
        rewards: { INT: 5, GOL: 5, CHA: 2 },
        coins: 17,
        timeTag: '工程交付',
        originTags: ['campus_tech'],
        slotTags: ['midday', 'evening'],
      },
      {
        title: '10 分钟版本整理与最小可演示打包',
        dramaPrompt:
          '清理临时调试文件、确认主分支可编译运行，哪怕先交付一个干净的小版本也是实打实的筹码！',
        durationMinutes: 10,
        rewards: { GOL: 5, WIL: 4, INT: 3 },
        coins: 15,
        timeTag: '节点收口',
        originTags: ['campus_tech'],
        slotTags: ['midday', 'lateNight'],
      },
    ],
  },

  career_break: {
    id: 'career_break',
    label: '职场破局 / 跳槽翻身',
    shortTag: 'CAREER · EDGE',
    tagline: '拒绝廉价内耗，用可量化战绩和不可替代筹码抢回议价权。',
    storyActTitle: '第一幕：职场筹码重构日',
    defaultPrimaryAffinity: 'GOL',
    defaultSecondaryAffinity: 'CHA',
    defaultIdentity: '职场突围者 / 项目交付与职业跃迁',
    defaultMainline: '打磨核心履历筹码并拿下关键岗位面试机会',
    defaultWeaknesses: '下班精神内耗、逃避改简历与复盘短板',
    examplePrompts: [
      '刚改完简历里最核心的两段项目量化指标',
      '打开招聘软件看了半小时反而焦虑刷起手机',
      '克制住摆烂冲动，完整复盘了一道高频业务面试题',
    ],
    starterMissions: [
      {
        title: '15 分钟筹码拆解：提炼一条可量化战绩',
        dramaPrompt:
          '别再堆砌“参与/负责”的流水账！立刻打开简历或复盘文档，15 分钟只重写 1 段带真实数据结果的核心战绩！',
        durationMinutes: 15,
        rewards: { GOL: 7, CHA: 4, WIL: 3 },
        coins: 20,
        timeTag: '首日破局',
        isStarter: true,
        originTags: ['career_break'],
        slotTags: ['morning', 'afternoon', 'evening'],
      },
      {
        title: '12 分钟目标清单校准：锁定 3 个高匹配机会',
        dramaPrompt:
          '别海投感动自己。用 12 分钟拆出目标岗位真正看重的 3 项硬能力，并标注你今晚就能补齐的一条！',
        durationMinutes: 12,
        rewards: { GOL: 6, INT: 4, WIL: 3 },
        coins: 17,
        timeTag: '首日破局',
        isStarter: true,
        originTags: ['career_break'],
        slotTags: ['midday', 'lateNight', 'rescue'],
      },
    ],
    ongoingMissions: [
      {
        title: '25 分钟高频面试模拟：开口讲清 1 个核心项目',
        dramaPrompt:
          '脑子里懂不等于面试能赢！计时 25 分钟按“背景-难点-动作-收益”大声复述 1 个项目，录下卡壳点当场重写！',
        durationMinutes: 25,
        rewards: { CHA: 7, GOL: 7, WIL: 3 },
        coins: 23,
        timeTag: '战力演练',
        originTags: ['career_break'],
        slotTags: ['morning', 'afternoon', 'evening'],
      },
      {
        title: '15 分钟精准投递与关键人脉破冰跟进',
        dramaPrompt:
          '筛选 2 家真正值得冲的岗位或业务线，定制开场白并完成投递跟进，把被动焦虑变成主动出击！',
        durationMinutes: 15,
        rewards: { GOL: 7, CHA: 4, WIL: 3 },
        coins: 18,
        timeTag: '筹码推进',
        originTags: ['career_break'],
        slotTags: ['midday', 'afternoon'],
      },
      {
        title: '10 分钟下班止损复盘：写下明日唯一高价值动作',
        dramaPrompt:
          '切断无意义的职场情绪反刍！花 10 分钟写清今天真正沉淀的可迁移资产，然后干脆休息恢复精力！',
        durationMinutes: 10,
        rewards: { WIL: 5, STR: 4, GOL: 3 },
        coins: 15,
        timeTag: '止损收尾',
        originTags: ['career_break'],
        slotTags: ['evening', 'lateNight'],
      },
    ],
  },

  creator_solo: {
    id: 'creator_solo',
    label: '一人公司 / 独立创作者',
    shortTag: 'SOLO · BUILD',
    tagline: '停止在脑海里空想完美大作，用最小闭环交付和真实反馈碾压犹豫。',
    storyActTitle: '第一幕：最小闭环上线日',
    defaultPrimaryAffinity: 'CHA',
    defaultSecondaryAffinity: 'GOL',
    defaultIdentity: '独立创作者 / 内容与产品最小闭环',
    defaultMainline: '完成本期作品或产品核心页并推向真实反馈',
    defaultWeaknesses: '过度追求完美却迟迟不发布、沉迷刷数据内耗',
    examplePrompts: [
      '刚写完本期核心脚本大纲并定好了首屏切入点',
      '盯着流量数据内耗了 40 分钟，新内容一字未动',
      '忍住没跟风刷热点，专心打磨完了今天要发的版本',
    ],
    starterMissions: [
      {
        title: '20 分钟最小交付：写出今天要发布的首版骨架',
        dramaPrompt:
          '未发布的作品等于零！关掉参考借鉴标签页，20 分钟只写清本期内容或产品页的开头钩子与三段核心骨架！',
        durationMinutes: 20,
        rewards: { CHA: 6, GOL: 6, WIL: 3 },
        coins: 20,
        timeTag: '首日破局',
        isStarter: true,
        originTags: ['creator_solo'],
        slotTags: ['morning', 'afternoon', 'evening'],
      },
      {
        title: '12 分钟选题去伪存真：锁定 1 个必发切口',
        dramaPrompt:
          '别在 5 个想法之间来回横跳！用 12 分钟砍掉犹豫，写下今天唯一要发布的标题、目标受众和第一句开场！',
        durationMinutes: 12,
        rewards: { CHA: 5, GOL: 5, WIL: 3 },
        coins: 16,
        timeTag: '首日破局',
        isStarter: true,
        originTags: ['creator_solo'],
        slotTags: ['midday', 'lateNight', 'rescue'],
      },
    ],
    ongoingMissions: [
      {
        title: '25 分钟硬核生产：只管推进正文/视觉初稿，不许边写边改',
        dramaPrompt:
          '完美主义是创作最大毒药！开启 25 分钟只输出不删改模式，一口气把草稿推进到可以剪辑或预览的程度！',
        durationMinutes: 25,
        rewards: { CHA: 8, GOL: 6, WIL: 4 },
        coins: 24,
        timeTag: '创作冲刺',
        originTags: ['creator_solo'],
        slotTags: ['morning', 'afternoon', 'evening'],
      },
      {
        title: '15 分钟发布前收口：打磨标题封面与首屏钩子',
        dramaPrompt:
          '好内容也怕平庸包装。花 15 分钟写出 3 版高对比标题/首屏文案并选出最锋利的那一版准备发出！',
        durationMinutes: 15,
        rewards: { CHA: 6, GOL: 5, INT: 2 },
        coins: 18,
        timeTag: '上线收口',
        originTags: ['creator_solo'],
        slotTags: ['midday', 'evening'],
      },
      {
        title: '10 分钟用户反馈采样：提炼 1 条可复用规律',
        dramaPrompt:
          '别盯着阅读量焦虑！用 10 分钟看评论或留存拐点，只提取 1 条下一期立刻能改的硬结论就撤！',
        durationMinutes: 10,
        rewards: { GOL: 5, INT: 4, WIL: 3 },
        coins: 15,
        timeTag: '反馈迭代',
        originTags: ['creator_solo'],
        slotTags: ['midday', 'lateNight'],
      },
    ],
  },

  exam_sprint: {
    id: 'exam_sprint',
    label: '高压备考 / 上岸冲刺',
    shortTag: 'SPRINT · RANK',
    tagline: '撕掉假努力抄书表象，用闭卷输出和错题清零稳稳抢分上岸。',
    storyActTitle: '第一幕：闭卷抢分突围日',
    defaultPrimaryAffinity: 'WIL',
    defaultSecondaryAffinity: 'INT',
    defaultIdentity: '高压冲刺备考者 / 考公考研考证突围',
    defaultMainline: '稳住每日高频真题刷题量并彻底清零错题盲区',
    defaultWeaknesses: '假努力抄笔记、背书半小时就切屏摸鱼',
    examplePrompts: [
      '刚闭卷刷完一套核心真题并红笔订正了错题',
      '背专业课背到一半又打开手机刷了半小时视频',
      '顶住犯困诱惑按计划完成了今日错题本复盘',
    ],
    starterMissions: [
      {
        title: '20 分钟闭卷硬攻：死磕 1 组高频错题/考点',
        dramaPrompt:
          '合上完美笔记别再抄了！拿起真题和草稿纸，20 分钟闭卷连做 1 组高频失分题并当场写出卡壳原因！',
        durationMinutes: 20,
        rewards: { WIL: 7, INT: 6 },
        coins: 20,
        timeTag: '首日破局',
        isStarter: true,
        originTags: ['exam_sprint'],
        slotTags: ['morning', 'afternoon', 'evening'],
      },
      {
        title: '12 分钟盲写默背：检验核心高频考点留存率',
        dramaPrompt:
          '看懂不等于考场写得出来！用 12 分钟在一张白纸上默写今天最关键的 3 个核心考点框架，写不出的标红重击！',
        durationMinutes: 12,
        rewards: { INT: 6, WIL: 5 },
        coins: 16,
        timeTag: '首日破局',
        isStarter: true,
        originTags: ['exam_sprint'],
        slotTags: ['midday', 'lateNight', 'rescue'],
      },
    ],
    ongoingMissions: [
      {
        title: '30 分钟限时真题实战：严格掐表不翻解析',
        dramaPrompt:
          '把平时当考场，考场才能像平时！手机静音放远，30 分钟一口气做完一组真题再统一对答案！',
        durationMinutes: 30,
        rewards: { INT: 8, WIL: 7, GOL: 2 },
        coins: 25,
        timeTag: '抢分实战',
        originTags: ['exam_sprint'],
        slotTags: ['morning', 'afternoon'],
      },
      {
        title: '15 分钟错题绝杀复盘：重做 3 道昨天做错的题',
        dramaPrompt:
          '错题不重做等于白刷！挑出昨天标红的 3 道顽固错题，挡住解析重新推一遍，彻底堵死失分口！',
        durationMinutes: 15,
        rewards: { INT: 6, WIL: 5 },
        coins: 18,
        timeTag: '盲区清零',
        originTags: ['exam_sprint'],
        slotTags: ['midday', 'evening'],
      },
      {
        title: '10 分钟睡前主动回忆 + 准时停笔保状态',
        dramaPrompt:
          '疲劳战效率暴跌只会自我感动。花 10 分钟快速过一遍今日核心口诀，铃响立刻停笔休息保明早精力！',
        durationMinutes: 10,
        rewards: { WIL: 6, STR: 4, INT: 3 },
        coins: 16,
        timeTag: '续航保底',
        originTags: ['exam_sprint'],
        slotTags: ['lateNight'],
      },
    ],
  },

  custom: {
    id: 'custom',
    label: '自由觉醒 / 自定义剧本',
    shortTag: 'CUSTOM · ZERO',
    tagline: '不套现成模板，由你自己定义主线与翻盘法则。',
    storyActTitle: '第一幕：自主觉醒破冰日',
    defaultPrimaryAffinity: 'INT',
    defaultSecondaryAffinity: 'WIL',
    defaultIdentity: '自由觉醒者',
    defaultMainline: '锁定眼下最迫切的一件现实硬目标',
    defaultWeaknesses: '拖延启动、被手机碎片信息流切碎注意力',
    examplePrompts: [
      '刚专心推进了 25 分钟今天最核心的一件事',
      '完了又刷了 40 分钟手机，正事还没动',
      '忍住熬夜和冲动消费，按计划收工复盘',
    ],
    starterMissions: [
      {
        title: '15 分钟零阻力破冰：切开主线第一块硬骨头',
        dramaPrompt:
          '不用等全部条件完美才开始！把无关标签页全关掉，现在专注 15 分钟，只推进当前主线里最先需要完成的一小步！',
        durationMinutes: 15,
        rewards: { WIL: 5, GOL: 5, INT: 4 },
        coins: 18,
        timeTag: '首日破局',
        isStarter: true,
        originTags: ['custom'],
        slotTags: ['morning', 'afternoon', 'evening', 'midday'],
      },
      {
        title: '10 分钟现实锚定：定下今日唯一不可退让的交付',
        dramaPrompt:
          '列清今天最重要那一件事的验收标准，并直接打开工作现场做完前 10 分钟启动动作！',
        durationMinutes: 10,
        rewards: { WIL: 6, GOL: 4 },
        coins: 15,
        timeTag: '首日破局',
        isStarter: true,
        originTags: ['custom'],
        slotTags: ['lateNight', 'rescue'],
      },
    ],
    ongoingMissions: [
      {
        title: '25 分钟单核推进：屏蔽干扰完成一个可验收节点',
        dramaPrompt:
          '同一时间只攻一个靶子！倒计时 25 分钟内不切屏、不查无关消息，直到手头这一步拿出清晰结果！',
        durationMinutes: 25,
        rewards: { GOL: 7, WIL: 6, INT: 4 },
        coins: 22,
        timeTag: '主力推进',
        originTags: ['custom'],
        slotTags: ['morning', 'afternoon', 'evening'],
      },
      {
        title: '15 分钟状态整理与秩序重启',
        dramaPrompt:
          '把杂乱桌面、待办和脑内噪音一次性清理干净，用 15 分钟把掌控感重新握回手里！',
        durationMinutes: 15,
        rewards: { CHA: 5, WIL: 5, STR: 3 },
        coins: 16,
        timeTag: '秩序校准',
        originTags: ['custom'],
        slotTags: ['midday', 'evening'],
      },
    ],
  },
};

export const ORIGIN_ARCHETYPE_LIST: OriginArchetypePreset[] = [
  ORIGIN_ARCHETYPES.campus_tech,
  ORIGIN_ARCHETYPES.career_break,
  ORIGIN_ARCHETYPES.creator_solo,
  ORIGIN_ARCHETYPES.exam_sprint,
  ORIGIN_ARCHETYPES.custom,
];

/** 归一化主修/副修属性，保证二者互异且均为合法五维键 */
export function resolveDistinctAffinities(
  primary: StatAffinityId,
  secondary: StatAffinityId,
): { primary: StatAffinityId; secondary: StatAffinityId } {
  const safePrimary: StatAffinityId = STAT_KEYS.includes(primary)
    ? primary
    : 'INT';
  const safeSecondary: StatAffinityId =
    STAT_KEYS.includes(secondary) && secondary !== safePrimary
      ? secondary
      : (STAT_KEYS.find((k) => k !== safePrimary) ?? 'WIL');
  return { primary: safePrimary, secondary: safeSecondary };
}

/**
 * 按初始主/副修属性计算开局五维点数与总经验：
 * 每项基础 2 点 + 主修 +8 + 副修 +4 => 总经验固定为 22 (< 100)，
 * 保证开局为 Lv.1 混沌路人、进度条可见推进且五维差异清晰（10 / 6 / 2）。
 */
export function computeInitialStatsFromAffinity(
  primary: StatAffinityId,
  secondary: StatAffinityId,
): { stats: StatsMap; totalExp: number } {
  const resolved = resolveDistinctAffinities(primary, secondary);
  const stats: StatsMap = {
    INT: INITIAL_STAT_BASE,
    CHA: INITIAL_STAT_BASE,
    STR: INITIAL_STAT_BASE,
    GOL: INITIAL_STAT_BASE,
    WIL: INITIAL_STAT_BASE,
  };
  stats[resolved.primary] += PRIMARY_AFFINITY_BONUS;
  stats[resolved.secondary] += SECONDARY_AFFINITY_BONUS;
  const totalExp = STAT_KEYS.reduce((sum, key) => sum + stats[key], 0);
  return { stats, totalExp };
}

/** 创建默认开篇剧情档案（供未绑定初始态与旧存档兜底） */
export function createDefaultNarrativeProfile(
  originId: OriginArchetypeId = 'custom',
): NarrativeProfile {
  const preset = ORIGIN_ARCHETYPES[originId] ?? ORIGIN_ARCHETYPES.custom;
  const resolved = resolveDistinctAffinities(
    preset.defaultPrimaryAffinity,
    preset.defaultSecondaryAffinity,
  );
  return {
    originId: preset.id,
    originLabel: preset.label,
    primaryAffinity: resolved.primary,
    secondaryAffinity: resolved.secondary,
    openingHook: `以【${preset.label}】剧本唤醒系统，围绕核心主线完成首日破冰翻盘。`,
    storyActTitle: preset.storyActTitle,
  };
}

/** 清理不安全文本片段，杜绝占位符泄露 */
function sanitizeNarrativeText(
  raw: string | undefined,
  fallback: string,
  maxLen: number,
): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/\$\{[^}]*\}/g, '')
    .replace(/\b(undefined|null|NaN)\b/gi, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

/** 从多步绑定载荷生成首日自洽剧情档案 */
export function buildNarrativeFromBindPayload(
  payload: BindSystemPayload,
): NarrativeProfile {
  const preset =
    ORIGIN_ARCHETYPES[payload.originId] ?? ORIGIN_ARCHETYPES.custom;
  const resolved = resolveDistinctAffinities(
    payload.primaryAffinity,
    payload.secondaryAffinity,
  );

  const originLabel =
    payload.originId === 'custom'
      ? sanitizeNarrativeText(payload.customOriginLabel, preset.label, 24)
      : preset.label;

  const nickname = sanitizeNarrativeText(payload.nickname, '宿主', 16);
  const mainline = sanitizeNarrativeText(
    payload.currentMainline,
    preset.defaultMainline,
    48,
  );
  const weaknesses = sanitizeNarrativeText(
    payload.weaknesses,
    preset.defaultWeaknesses,
    36,
  );

  const primaryName = STAT_META[resolved.primary].name;
  const secondaryName = STAT_META[resolved.secondary].name;
  const persona = payload.persona;

  let openingHook = '';
  if (persona === 'cold') {
    openingHook = `协议建档完成。宿主【${nickname}｜${originLabel}】，初始能量已优先灌注【${primaryName}】与【${secondaryName}】。针对障碍「${weaknesses}」，即刻切入主线「${mainline}」首日破局。`;
  } else if (persona === 'flatter') {
    openingHook = `叮！${nickname}大人以【${originLabel}】绝世剧本正式激活系统！统子已把开局天赋全点在【${primaryName}+${secondaryName}】上，别让「${weaknesses}」耽误您拿下「${mainline}」的爽剧大结局！`;
  } else {
    openingHook = `绑定生效，${nickname}。顶着【${originLabel}】的牌面，系统把开局筹码押在【${primaryName}】和【${secondaryName}】上——少再拿「${weaknesses}」当借口，今天先把「${mainline}」撕开一道口子！`;
  }

  return {
    originId: preset.id,
    originLabel,
    primaryAffinity: resolved.primary,
    secondaryAffinity: resolved.secondary,
    openingHook,
    storyActTitle: preset.storyActTitle,
  };
}

/** 按出身剧本返回专属示例指令（非校园理工剧本绝不出现电机/PWM示例） */
export function getOriginExamplePrompts(
  narrative?: Partial<NarrativeProfile> | null,
): string[] {
  const originId =
    narrative?.originId && narrative.originId in ORIGIN_ARCHETYPES
      ? narrative.originId
      : 'custom';
  return [...ORIGIN_ARCHETYPES[originId].examplePrompts];
}

/** 获取指定出身剧本的首日破冰任务候选池 */
export function getOriginStarterMissions(
  originId: OriginArchetypeId,
  mainline?: string,
): OriginMissionTemplate[] {
  const preset = ORIGIN_ARCHETYPES[originId] ?? ORIGIN_ARCHETYPES.custom;
  const cleanMainline = sanitizeNarrativeText(mainline, '', 22);
  return preset.starterMissions.map((item) => ({
    ...item,
    rewards: { ...item.rewards },
    dramaPrompt: cleanMainline
      ? `【首日主线：${cleanMainline}】${item.dramaPrompt}`
      : item.dramaPrompt,
  }));
}

/** 获取指定出身剧本的常规进阶任务候选池 */
export function getOriginOngoingMissions(
  originId: OriginArchetypeId,
): OriginMissionTemplate[] {
  const preset = ORIGIN_ARCHETYPES[originId] ?? ORIGIN_ARCHETYPES.custom;
  return preset.ongoingMissions.map((item) => ({
    ...item,
    rewards: { ...item.rewards },
  }));
}

function shapeMissionRewardsForAffinity(
  base: StatDelta,
  primary: StatAffinityId,
  secondary: StatAffinityId,
): StatDelta {
  const rewards: StatDelta = { ...base };
  rewards[primary] = Math.min(12, Math.max(6, rewards[primary] ?? 6));
  if (secondary !== primary) {
    rewards[secondary] = Math.min(10, Math.max(4, rewards[secondary] ?? 4));
  }
  return rewards;
}

/** 生成与人格、出身、属性倾向完全自洽的离线序章觉醒结果 */
export function buildOfflineOnboardingGenesis(
  stateSnapshot: LifeOSState,
  starterMissionOverride?: FocusMission,
): OnboardingGenesisResult {
  const personaKey: PersonaType =
    stateSnapshot.settings.persona in PERSONA_META
      ? stateSnapshot.settings.persona
      : 'savage';
  const narrative =
    stateSnapshot.profile.narrative ?? createDefaultNarrativeProfile('custom');
  const preset =
    ORIGIN_ARCHETYPES[narrative.originId] ?? ORIGIN_ARCHETYPES.custom;
  const { primary, secondary } = resolveDistinctAffinities(
    narrative.primaryAffinity,
    narrative.secondaryAffinity,
  );

  const nickname = sanitizeNarrativeText(stateSnapshot.nickname, '宿主', 16);
  const originLabel = sanitizeNarrativeText(
    narrative.originLabel,
    preset.label,
    24,
  );
  const mainline = sanitizeNarrativeText(
    stateSnapshot.profile.currentMainline,
    preset.defaultMainline,
    40,
  );
  const weaknesses = sanitizeNarrativeText(
    stateSnapshot.profile.weaknesses,
    preset.defaultWeaknesses,
    32,
  );

  const primaryName = STAT_META[primary].name;
  const secondaryName = STAT_META[secondary].name;
  const personaMeta = PERSONA_META[personaKey];

  let personaHook = '';
  if (personaKey === 'cold') {
    personaHook = `灵魂绑定已生效。宿主【${nickname}｜${originLabel}】，初始点数已向【${primaryName}/${secondaryName}】倾斜。阻滞项「${weaknesses}」已入档，立刻推进首日任务击穿「${mainline}」。`;
  } else if (personaKey === 'flatter') {
    personaHook = `叮！欢迎${nickname}大人开启【${originLabel}】爽剧模式！统子已为您重注【${primaryName}+${secondaryName}】开局天赋，别让「${weaknesses}」挡路，首日直接把「${mainline}」拿下！`;
  } else {
    personaHook = `协议已锁死，${nickname}。顶着【${originLabel}】的主修配置（${primaryName}/${secondaryName}），别再被「${weaknesses}」按在地上摩擦——现在就去推进「${mainline}」！`;
  }

  const neutralDefaultHook = createDefaultNarrativeProfile(preset.id).openingHook;
  const cleanedOpeningHook = sanitizeNarrativeText(
    narrative.openingHook,
    '',
    140,
  );
  const shouldUsePersonaHook =
    !cleanedOpeningHook ||
    cleanedOpeningHook.length < 12 ||
    cleanedOpeningHook === neutralDefaultHook ||
    cleanedOpeningHook === preset.tagline;
  const prologueLine = shouldUsePersonaHook ? personaHook : cleanedOpeningHook;

  let starterMission: FocusMission;
  if (starterMissionOverride) {
    starterMission = starterMissionOverride;
  } else {
    const starterPool = getOriginStarterMissions(preset.id, mainline);
    const tpl = starterPool[0];
    starterMission = {
      id: `fm_start_${Date.now().toString(36)}`,
      title: tpl.title,
      dramaPrompt: `${personaMeta.scanHeader} ${tpl.dramaPrompt}`,
      durationMinutes: tpl.durationMinutes,
      rewards: shapeMissionRewardsForAffinity(tpl.rewards, primary, secondary),
      coins: tpl.coins,
      timeTag: tpl.timeTag ?? '首日破局',
      isAiGenerated: false,
    };
  }

  return {
    storyActTitle: sanitizeNarrativeText(
      narrative.storyActTitle,
      preset.storyActTitle,
      28,
    ),
    openingHook: prologueLine.slice(0, 140),
    prologueLine,
    starterMission,
    initialMemory: `初始剧本【${originLabel}】，主修${primaryName}/${secondaryName}，警惕诱因：${weaknesses}`,
    isAiGenerated: false,
  };
}
