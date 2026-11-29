import { resolveDistinctAffinities } from '../config/narrativeConfig';
import { STAT_KEYS, STAT_META } from '../config/systemConfig';
import type {
  LifeOSState,
  NarrativeProfile,
  PersonaType,
  StatDelta,
  SystemVerdict,
} from '../types/system';
import { getCurrentTimeSlot, pickOfflineFocusMission } from './timeContext';

/** 清洗字符串片段，杜绝模板占位符、undefined/null/NaN 或控制字符泄露 */
function cleanField(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\$\{[^}]*\}/g, '')
    .replace(/\b(undefined|null|NaN)\b/gi, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

interface SpeechContext {
  persona: PersonaType;
  nickname: string;
  originLabel: string;
  identity: string;
  mainline: string;
  shortMainline: string;
  weaknesses: string;
  primaryAffinity: ReturnType<typeof resolveDistinctAffinities>['primary'];
  secondaryAffinity: ReturnType<typeof resolveDistinctAffinities>['secondary'];
  primaryName: string;
  secondaryName: string;
}

/** 提炼零占位符泄露的说话人设上下文 */
export function buildSpeechContext(state: LifeOSState): SpeechContext {
  const persona: PersonaType =
    state.settings.persona === 'cold' ||
    state.settings.persona === 'flatter' ||
    state.settings.persona === 'savage'
      ? state.settings.persona
      : 'savage';

  const p = state.profile;
  const narrative = p?.narrative;
  const { primary, secondary } = resolveDistinctAffinities(
    narrative?.primaryAffinity ?? 'INT',
    narrative?.secondaryAffinity ?? 'WIL',
  );

  const nickname = cleanField(state.nickname, 16) || '宿主';
  const originLabel =
    cleanField(narrative?.originLabel, 24) ||
    cleanField(p?.identity, 24) ||
    '逆袭线宿主';
  const identity = cleanField(p?.identity, 24) || originLabel;
  const mainline =
    cleanField(p?.currentMainline, 36) ||
    cleanField(narrative?.openingHook, 36) ||
    '当前核心逆袭主线';
  const shortMainline =
    mainline.length > 22 ? `${mainline.slice(0, 22)}…` : mainline;
  const weaknesses = cleanField(p?.weaknesses, 24) || '惯性拖延与分心诱惑';

  return {
    persona,
    nickname,
    originLabel,
    identity,
    mainline,
    shortMainline,
    weaknesses,
    primaryAffinity: primary,
    secondaryAffinity: secondary,
    primaryName: STAT_META[primary].name,
    secondaryName: STAT_META[secondary].name,
  };
}

/** 按用户口述文本关键词与宿主属性倾向智能估算属性增量（离线兜底时使用） */
export function inferPositiveRewards(
  text: string,
  narrative?: NarrativeProfile,
): {
  rewards: StatDelta;
  coins: number;
  title: string;
} {
  const clean = cleanField(text, 24) || '完成一次现实推进';
  const { primary, secondary } = resolveDistinctAffinities(
    narrative?.primaryAffinity ?? 'INT',
    narrative?.secondaryAffinity ?? 'WIL',
  );

  let matched = true;
  let rewards: StatDelta;
  let coins: number;

  if (
    /跑步|健身|锻炼|力量|有氧|深蹲|俯卧撑|早睡|睡了|睡眠|游泳|打球/.test(text)
  ) {
    rewards = { STR: 7, WIL: 3 };
    coins = 16;
  } else if (/整理|收拾|桌面|打扫|洗漱|护肤|理发|穿搭|洗澡/.test(text)) {
    rewards = { CHA: 5, WIL: 3 };
    coins = 14;
  } else if (
    /视频|剪辑|脚本|发文|投稿|文案|设计|演讲|汇报|沟通|展示|作品集/.test(text)
  ) {
    rewards = { CHA: 6, GOL: 5, WIL: 3 };
    coins = 18;
  } else if (
    /调通|代码|bug|报错|电路|报告|论文|作业|推导|复习|单词|读书|阅读|源码|项目|写完|提交|刷题|真题|模考|背诵|错题/.test(
      text,
    )
  ) {
    rewards = { INT: 8, GOL: 5, WIL: 3 };
    coins = 20;
  } else if (/攒钱|记账|简历|投递|面试|复盘|搞钱|接单|规划/.test(text)) {
    rewards = { GOL: 8, WIL: 3 };
    coins = 20;
  } else {
    matched = false;
    const support =
      primary !== 'WIL' && secondary !== 'WIL'
        ? 'WIL'
        : primary !== 'GOL' && secondary !== 'GOL'
          ? 'GOL'
          : 'INT';
    rewards = {
      [primary]: 7,
      [secondary]: 4,
      [support]: 2,
    };
    coins = 16;
  }

  if (matched) {
    if ((rewards[primary] ?? 0) > 0) {
      rewards[primary] = Math.min(12, (rewards[primary] ?? 0) + 2);
      coins += 2;
    } else {
      rewards[primary] = 2;
    }

    if (secondary !== primary) {
      const currentKeys = STAT_KEYS.filter((k) => (rewards[k] ?? 0) > 0).length;
      if ((rewards[secondary] ?? 0) > 0) {
        rewards[secondary] = Math.min(12, (rewards[secondary] ?? 0) + 1);
      } else if (currentKeys < 4) {
        rewards[secondary] = 1;
      }
    }
  }

  return {
    title: clean,
    rewards,
    coins,
  };
}

/** 构造超时抓包认罚时的人格化系统回怼文案 */
export function buildOfflineOverdueReply(
  state: LifeOSState,
  missionTitle: string,
  rescueMinutes = 5,
): string {
  const ctx = buildSpeechContext(state);
  const safeTitle = cleanField(missionTitle, 28) || '限时推进任务';

  const lines: Record<PersonaType, string> = {
    cold: `任务《${safeTitle}》已确认超时失守。针对你【${ctx.originLabel}】路径上的薄弱环节（${ctx.weaknesses}），已核扣意志 -5。主线「${ctx.shortMainline}」不允许继续失血，已强行切入 ${rescueMinutes} 分钟零阻力急救，立即重连执行。`,
    flatter: `${ctx.nickname}大人总算回来啦！《${safeTitle}》超时肯定又是「${ctx.weaknesses}」在捣乱对不对？统子按规矩先替您记一笔意志 -5，但这点小波折挡不住您【${ctx.originLabel}】攻克「${ctx.shortMainline}」的逆袭大势——已备好 ${rescueMinutes} 分钟急救任务，咱们一秒翻盘！`,
    savage: `《${safeTitle}》超时这么久才肯冒头，又是被「${ctx.weaknesses}」拽进沟里了吧？顶着【${ctx.originLabel}】的牌子，主线「${ctx.shortMainline}」还卡着呢！老实收下意志 -5 罚单，我给你切了 ${rescueMinutes} 分钟最小急救，别拿愧疚当继续摆烂的挡箭牌！`,
  };

  return lines[ctx.persona];
}

/** 离线或未配置 API Key 时的本地智能规则路由（按人格、出身与属性倾向全链路裁决） */
export function judgeUserInputOffline(
  state: LifeOSState,
  userText: string,
): SystemVerdict {
  const text = userText.trim();
  const timeCtx = getCurrentTimeSlot();
  const ctx = buildSpeechContext(state);

  const isGreetingChitchat =
    text.length <= 18 &&
    /^(你好|在吗|哈喽|hi|hello|你是谁|干嘛呢|在不在|早安|晚安|系统在吗)[？?！!。]*$/i.test(
      text,
    );

  // 剥离“没熬夜 / 不摸鱼 / 不想玩游戏 / 不想打1小时游戏 / 没去喝奶茶 / 忍住熬夜 / 克制住刷手机”等否定或成功克制恶习短语，避免误判为破戒或消费
  const positiveViceText = text.replace(
    /(?:没有|没去|没|未|不想|不打算|不准备|不怎么|不再|不|拒绝|戒掉|远离|(?<!没|没有|没能)(?:忍住(?:了|不)?|克制(?:住了?|了|不)?|顶住(?:了|不)?|管住(?:了|不)?))(?:去|再)?(?:熬夜|晚睡|通宵|破戒|刷手机|刷了手机|刷起手机|摸鱼|摆烂了?|暴饮暴食|拖延|浪费|内耗|消磨|打[^，。！？,.!?]{0,6}游戏|玩[^，。！？,.!?]{0,6}游戏|玩|看[^，。！？,.!?]{0,6}(?:剧|番|电影)|(?:喝|点|买)[^，。！？,.!?]{0,6}(?:奶茶|咖啡)|吃[^，。！？,.!?]{0,6}(?:大餐|火锅|烤肉)|放松)/g,
    '',
  );

  const hasConfession =
    /熬夜|晚睡|通宵|破戒|刷了(?![^，。！？,.!?]{0,16}(?:题|真题|试卷|模考|习题|算法|力扣|leetcode|代码))|刷起手机|刷手机|摸鱼|(?<!快|不|没)摆烂了|暴饮暴食|没(?:有|能)?(?:忍住|克制|顶住|管住)|(?:忍|克制|顶|管|控制)不住|忍不了|没戒掉|拖延|浪费|躺了|没动|内耗|未动|一字未动|荒废|消磨/i.test(
      positiveViceText,
    );

  // 1. 反杀心魔（克制冲动）—— 优先于破戒与求助检测，并排除“没(有/能)忍住...”及真实破戒夹杂
  if (
    /忍住|克制|没吃|没刷|没买|没点|没熬夜|没摸鱼|没内耗|没看剧|没喝|没拖延|顶住|硬刚|戒掉|管住/.test(
      text,
    ) &&
    !/没(?:有|能)?(?:忍住|克制|顶住|管住)|(?:忍|克制|顶|管|控制)不住|忍不了|没戒掉/.test(
      text,
    ) &&
    !hasConfession
  ) {
    const demonDelta: StatDelta = { WIL: 9, GOL: 3 };
    if (ctx.primaryAffinity !== 'WIL' && ctx.primaryAffinity !== 'GOL') {
      demonDelta[ctx.primaryAffinity] = 2;
    }

    const replies: Record<PersonaType, string> = {
      cold: `心魔拦截确认。面对「${ctx.weaknesses}」诱因未触发失控，意志防线判定通过。这是【${ctx.originLabel}】推进「${ctx.shortMainline}」最稀缺的纪律增量。`,
      flatter: `帅炸了！${ctx.nickname}大人竟硬生生顶住了「${ctx.weaknesses}」的诱惑！这波意志反杀直接让「${ctx.shortMainline}」气运暴涨，高额意志重赏已下发！`,
      savage: `总算长出息了！平时最容易在「${ctx.weaknesses}」上栽跟头，今天居然硬生生刹住了车。把这股狠劲留给「${ctx.shortMainline}」，别三分钟热度！`,
    };

    return {
      intent: 'CLAIM_DONE',
      isDemonSlay: true,
      actionTitle: `反杀心魔：${cleanField(text, 20) || '克制诱惑'}`,
      statDelta: demonDelta,
      coins: 18,
      reply: replies[ctx.persona],
    };
  }

  // 2. 破戒 / 摸鱼 / 熬夜 / 刷手机 / 内耗坦白 -> 扣分 + 立即附带急救任务
  if (hasConfession) {
    const isSleep = /熬夜|晚睡|通宵/.test(positiveViceText);
    const statDelta: StatDelta = isSleep
      ? { STR: -5, CHA: -3 }
      : { WIL: -5, GOL: -3 };
    const rescue = pickOfflineFocusMission(state, {
      excludeTitle: state.focusMission?.title,
      poolOverride: 'rescue',
    });

    const replies: Record<PersonaType, string> = {
      cold: `因果律扣分确认。针对你【${ctx.originLabel}】路径上的薄弱点（${ctx.weaknesses}），已核扣对应点数。主线「${ctx.shortMainline}」不会自行推进——已锁定 ${rescue.durationMinutes} 分钟急救《${rescue.title}》，立即止损。`,
      flatter: `哎呀${ctx.nickname}大人！差点又被「${ctx.weaknesses}」偷家啦！按规矩先记一笔小罚，但您【${ctx.originLabel}】攻克「${ctx.shortMainline}」的剧本可不能卡在这——统子火速拉起 ${rescue.durationMinutes} 分钟《${rescue.title}》，一秒翻盘！`,
      savage: `又掉进「${ctx.weaknesses}」的坑里了？顶着【${ctx.originLabel}】的身份，主线「${ctx.shortMainline}」可不会等你愧疚完再推进。扣分认罚，我给你挂上 ${rescue.durationMinutes} 分钟《${rescue.title}》，立刻动手止损！`,
    };

    return {
      intent: 'CONFESS_DEBUFF',
      actionTitle: cleanField(text, 24) || '失控破戒记录',
      statDelta,
      reply: replies[ctx.persona],
      assignedMission: {
        title: rescue.title,
        dramaPrompt: rescue.dramaPrompt,
        durationMinutes: rescue.durationMinutes,
        rewards: rescue.rewards,
        coins: rescue.coins,
        timeTag: '紧急破冰',
      },
      newMemories: isSleep ? ['存在深夜熬夜倾向，需加强晚间断屏控制'] : undefined,
    };
  }

  // 2. 求助 / 摆烂急救 / 有空档 / 请求派单（排除“干嘛呢”纯寒暄）
  if (
    !isGreetingChitchat &&
    /不知道干|不知道做|救我|急救|卡住|不想动|(?<!不|没)摆烂|有空档|派个|给我安排|安排一下|怎么安排|干点啥|干点什么|做什么好|干嘛(?!呢)|无聊/.test(
      positiveViceText,
    )
  ) {
    const isEmergency = /救|卡住|不想动|摆烂|刷手机/.test(text);
    const mission = pickOfflineFocusMission(state, {
      excludeTitle: state.focusMission?.title,
      poolOverride: isEmergency ? 'rescue' : timeCtx.slot,
    });

    const replies: Record<PersonaType, string> = {
      cold: `时序校准完成（${timeCtx.label}）。结合你的【${ctx.originLabel}】与主线「${ctx.shortMainline}」，已锁定当前最优切入点《${mission.title}》（${mission.durationMinutes} 分钟），倒计时启动。`,
      flatter: `收到！${ctx.nickname}大人在【${timeCtx.label}】斗志在线！统子结合您【${ctx.originLabel}】的${ctx.primaryName}优势，围绕「${ctx.shortMainline}」挑了《${mission.title}》，${mission.durationMinutes} 分钟轻松拿下！`,
      savage: `现在是【${timeCtx.label}】，别坐在那儿干耗了！盯着你的【${ctx.originLabel}】主线「${ctx.shortMainline}」，立刻执行《${mission.title}》（${mission.durationMinutes} 分钟），做完再说话！`,
    };

    return {
      intent: 'REQUEST_QUEST',
      reply: replies[ctx.persona],
      assignedMission: {
        title: mission.title,
        dramaPrompt: mission.dramaPrompt,
        durationMinutes: mission.durationMinutes,
        rewards: mission.rewards,
        coins: mission.coins,
        timeTag: mission.timeTag,
      },
    };
  }

  // 3. 申请消费 / 犒劳自己 -> 动态报价，够钱批条，不够钱派单赚赏金（已剥离“没看剧/不想打1小时游戏/没喝奶茶”等否定词）
  if (
    /想玩|打[^，。！？,.!?]{0,6}游戏|玩[^，。！？,.!?]{0,6}游戏|看[^，。！？,.!?]{0,6}(?:剧|番|电影)|吃[^，。！？,.!?]{0,4}(?:大餐|火锅|烤肉)|(?:喝|点)[^，。！？,.!?]{0,4}(?:奶茶|咖啡)|大餐|火锅|烤肉|奶茶|咖啡|犒劳|奖励自己|放松|兑换|想买/.test(
      positiveViceText,
    )
  ) {
    let cost = 40;
    if (/大餐|火锅|烤肉|吃顿好的/.test(text)) cost = 80;
    else if (/游戏|看[^，。！？,.!?]{0,6}(?:剧|番|电影)|电影/.test(text)) cost = 30;
    else if (/外设|装备|买/.test(text)) cost = 120;

    const shortTitle = cleanField(text, 22) || '现实犒赏';
    if (state.coins >= cost) {
      const replies: Record<PersonaType, string> = {
        cold: `核销「${shortTitle}」报价 ${cost} 金币。当前余额 ${state.coins} 金币，满足结算条件。主线「${ctx.shortMainline}」阶段休整许可生效，准许放行。`,
        flatter: `必须批！${ctx.nickname}大人为「${ctx.shortMainline}」攒下 ${state.coins} 金币家底，「${shortTitle}」区区 ${cost} 金币统子双手奉上，痛快去享乐！`,
        savage: `「${shortTitle}」核定 ${cost} 金币。你手里攥着 ${state.coins} 金币，确实是围绕「${ctx.shortMainline}」真刀真枪干出来的，滚去放风吧，玩完准时回来！`,
      };

      return {
        intent: 'REDEEM_REWARD',
        actionTitle: shortTitle,
        rewardCost: cost,
        reply: replies[ctx.persona],
      };
    }

    const gap = cost - state.coins;
    const earnMission = pickOfflineFocusMission(state, {
      excludeTitle: state.focusMission?.title,
      poolOverride: timeCtx.slot,
    });

    const insufficientReplies: Record<PersonaType, string> = {
      cold: `核销「${shortTitle}」需 ${cost} 金币，当前仅 ${state.coins} 金币（缺口 ${gap}）。${ctx.identity}在推进「${ctx.shortMainline}」前无权透支，先完成《${earnMission.title}》补足赏金。`,
      flatter: `${ctx.nickname}大人别急！「${shortTitle}」要 ${cost} 金币，金库目前 ${state.coins} 金币（就差 ${gap} 啦）！统子先派好《${earnMission.title}》，干完立马带您风风光光兑换！`,
      savage: `想「${shortTitle}」？系统报价 ${cost} 金币，你才 ${state.coins} 金币（差 ${gap} 个）。${ctx.identity}主线「${ctx.shortMainline}」还没打穿就想享福？先做完《${earnMission.title}》挣够钱再说！`,
    };

    return {
      intent: 'REDEEM_REWARD',
      actionTitle: shortTitle,
      rewardCost: cost,
      reply: insufficientReplies[ctx.persona],
      assignedMission: {
        title: earnMission.title,
        dramaPrompt: earnMission.dramaPrompt,
        durationMinutes: earnMission.durationMinutes,
        rewards: earnMission.rewards,
        coins: earnMission.coins,
        timeTag: '赏金冲刺',
      },
    };
  }

  // 4. 交代新主线 / DDL / 个人情况（排除纯完工汇报语句，如“写完并提交了本周的实验报告和代码”“今天主线任务写完了，收工！”）
  const hasExplicitCompletion =
    /写完|做完|完成|提交|交了|调通|搞定|刷完|考完|收工|复习完|学完|背完|练完|改完|看完|读完/.test(
      text,
    );
  const hasPlanningOrDeadlineMarker =
    /DDL|死线|主线(?:[：:是]|设为|改为|换成|调整|更新)|要交|我要|计划|目标/i.test(
      text,
    );
  if (
    /这周|本周|DDL|死线|主线|考试|作业要交|我要做|换计划|我是|专业|作息|下周|月底/.test(
      text,
    ) &&
    !(hasExplicitCompletion && !hasPlanningOrDeadlineMarker)
  ) {
    const shortInput = cleanField(text, 36) || '主线更新';
    const replies: Record<PersonaType, string> = {
      cold: `档案校准完成。已将「${shortInput}」并入【${ctx.originLabel}】主线与长期记忆，后续任务与【${ctx.primaryName}/${ctx.secondaryName}】成长权重同步重排。`,
      flatter: `叮！统子记牢啦！「${shortInput}」已写进【${ctx.originLabel}】最新主线剧本，接下来派单都会贴着您【${ctx.primaryName}+${ctx.secondaryName}】的天赋走！`,
      savage: `行，总算交代新动向了。已把「${shortInput}」写入你【${ctx.originLabel}】的主线档案。记住你的【${ctx.primaryName}】主修方向，别过两天又被「${ctx.weaknesses}」打回原形！`,
    };

    return {
      intent: 'UPDATE_CONTEXT',
      reply: replies[ctx.persona],
      profilePatch: {
        currentMainline: cleanField(text, 100) || ctx.mainline,
      },
      newMemories: [`近期焦点：${cleanField(text, 60)}`],
    };
  }

  // 5. 极短纯寒暄判定为闲聊，其余默认判定为成果汇报结算
  if (isGreetingChitchat) {
    const replies: Record<PersonaType, string> = {
      cold: `智脑在线。当前宿主【${ctx.nickname}｜${ctx.originLabel}】，主线「${ctx.shortMainline}」，警戒项「${ctx.weaknesses}」。请直接汇报实绩、坦白破戒或索取指令。`,
      flatter: `叮！统子随时在呢！${ctx.nickname}大人，咱们【${ctx.originLabel}】主线「${ctx.shortMainline}」正火热推进，避开「${ctx.weaknesses}」的坑您就是天选主角，今天想干哪一票？`,
      savage: `少在这儿寒暄试探了。你【${ctx.originLabel}】的主线「${ctx.shortMainline}」推完没有？还是又犯了「${ctx.weaknesses}」？有事报战果，没事就接令开干！`,
    };

    return {
      intent: 'CHITCHAT',
      reply: replies[ctx.persona],
    };
  }

  const inferred = inferPositiveRewards(text, state.profile?.narrative);
  const doneReplies: Record<PersonaType, string> = {
    cold: `节点「${inferred.title}」核验入账。已按【${ctx.primaryName}】优先权重结算维度增量与金币。保持输出频率，继续推进「${ctx.shortMainline}」。`,
    flatter: `成了！「${inferred.title}」漂亮落地！不愧是【${ctx.originLabel}】的逆袭主角，离彻底拿下「${ctx.shortMainline}」又近一步，趁手热继续冲！`,
    savage: `勉强算干了件实事，「${inferred.title}」入账了。别推进这么一点就开始飘，你的【${ctx.originLabel}】主线「${ctx.shortMainline}」还等着收官，接着干！`,
  };

  return {
    intent: 'CLAIM_DONE',
    isDemonSlay: false,
    actionTitle: inferred.title,
    statDelta: inferred.rewards,
    coins: inferred.coins,
    reply: doneReplies[ctx.persona],
  };
}
