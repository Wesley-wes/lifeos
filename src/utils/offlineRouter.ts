import type { LifeOSState, StatDelta, SystemVerdict } from '../types/system';
import { getCurrentTimeSlot, pickOfflineFocusMission } from './timeContext';

/** 按用户口述文本关键词智能估算属性增量（离线兜底时使用） */
function inferPositiveRewards(text: string): {
  rewards: StatDelta;
  coins: number;
  title: string;
} {
  const clean = text.trim().slice(0, 24) || '完成一次现实推进';
  if (/跑步|健身|锻炼|力量|有氧|深蹲|俯卧撑|早睡|睡了|睡眠|游泳|打球/.test(text)) {
    return {
      title: clean,
      rewards: { STR: 7, WIL: 3 },
      coins: 16,
    };
  }
  if (/整理|收拾|桌面|打扫|洗漱|护肤|理发|穿搭|洗澡/.test(text)) {
    return {
      title: clean,
      rewards: { CHA: 5, WIL: 3 },
      coins: 14,
    };
  }
  if (/调通|代码|bug|报错|电路|报告|论文|作业|推导|复习|单词|读书|阅读|源码|项目|写完|提交/.test(text)) {
    return {
      title: clean,
      rewards: { INT: 7, GOL: 5, WIL: 3 },
      coins: 20,
    };
  }
  if (/攒钱|记账|简历|投递|面试|复盘|搞钱|接单/.test(text)) {
    return {
      title: clean,
      rewards: { GOL: 8, WIL: 3 },
      coins: 20,
    };
  }
  return {
    title: clean,
    rewards: { GOL: 5, INT: 4, WIL: 3 },
    coins: 16,
  };
}

/** 离线或未配置 API Key 时的本地智能规则路由（确保用户一句话输入全链路立即可用） */
export function judgeUserInputOffline(
  state: LifeOSState,
  userText: string,
): SystemVerdict {
  const text = userText.trim();
  const timeCtx = getCurrentTimeSlot();

  // 1. 破戒 / 摸鱼 / 熬夜坦白 -> 扣分 + 立即附带 5 分钟急救任务
  if (
    /熬夜|破戒|刷了|摸鱼|摆烂了|暴饮暴食|没忍住|拖延|浪费|躺了|没动/.test(text)
  ) {
    const isSleep = /熬夜|晚睡|通宵/.test(text);
    const statDelta: StatDelta = isSleep
      ? { STR: -5, CHA: -3 }
      : { WIL: -5, GOL: -3 };
    const rescue = pickOfflineFocusMission(state, undefined, 'rescue');
    return {
      intent: 'CONFESS_DEBUFF',
      actionTitle: text.slice(0, 24) || '失控破戒记录',
      statDelta,
      reply: `【离线裁决】诚实认罚记账！已扣除对应点数。别光顾着自责，我已经直接给你拉起 5 分钟最小急救倒计时，现在按指令立刻止损！`,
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

  // 2. 求助 / 摆烂急救 / 有空档 / 请求派单
  if (
    /不知道干|不知道做|救我|急救|卡住|不想动|摆烂|有空档|派个|给我安排|干点啥|干嘛|无聊/.test(
      text,
    )
  ) {
    const isEmergency = /救|卡住|不想动|摆烂|刷手机/.test(text);
    const mission = pickOfflineFocusMission(
      state,
      state.focusMission?.title,
      isEmergency ? 'rescue' : timeCtx.slot,
    );
    return {
      intent: 'REQUEST_QUEST',
      reply: `【离线裁决】别瞎琢磨了！结合当前【${timeCtx.label}】时段，直接给你锁定下面这道限时指令，倒计时已启动！`,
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

  // 3. 申请消费 / 犒劳自己 -> 动态报价，够钱批条，不够钱派单赚赏金
  if (
    /想玩|打游戏|看剧|看番|吃大餐|火锅|烤肉|奶茶|咖啡|犒劳|奖励自己|放松|兑换|想买/.test(
      text,
    )
  ) {
    let cost = 40;
    if (/大餐|火锅|烤肉|吃顿好的/.test(text)) cost = 80;
    else if (/游戏|看剧|看番|电影/.test(text)) cost = 30;
    else if (/外设|装备|买/.test(text)) cost = 120;

    const shortTitle = text.slice(0, 22);
    if (state.coins >= cost) {
      return {
        intent: 'REDEEM_REWARD',
        actionTitle: shortTitle,
        rewardCost: cost,
        reply: `【离线裁决】系统报价 ${cost} 金币。你当前金库余额充足（${state.coins} 金币），准许批条放行，痛快去享受！`,
      };
    }

    const rescue = pickOfflineFocusMission(state, undefined, timeCtx.slot);
    return {
      intent: 'REDEEM_REWARD',
      actionTitle: shortTitle,
      rewardCost: cost,
      reply: `【离线裁决】想“${shortTitle}”？系统核定价格 ${cost} 金币，但你现在只有 ${state.coins} 金币（还差 ${cost - state.coins} 金币）！先做完我给你派的这波行动挣够赏金再玩！`,
      assignedMission: {
        title: rescue.title,
        dramaPrompt: rescue.dramaPrompt,
        durationMinutes: rescue.durationMinutes,
        rewards: rescue.rewards,
        coins: rescue.coins,
        timeTag: '赏金冲刺',
      },
    };
  }

  // 4. 交代新主线 / DDL / 个人情况
  if (
    /这周|本周|DDL|死线|主线|考试|作业要交|我要做|换计划|我是|专业|作息|下周|月底/.test(
      text,
    )
  ) {
    return {
      intent: 'UPDATE_CONTEXT',
      reply: `【离线裁决】收到！已把“${text.slice(0, 36)}”静默写入你的宿主主线与记忆档案，接下来的焦点任务都会围绕它转。`,
      profilePatch: {
        currentMainline: text.slice(0, 100),
      },
      newMemories: [`近期焦点：${text.slice(0, 60)}`],
    };
  }

  // 5. 反杀心魔（克制冲动）
  if (/忍住|克制|没吃|没刷|没买|没点|顶住|硬刚|戒掉|管住/.test(text)) {
    return {
      intent: 'CLAIM_DONE',
      isDemonSlay: true,
      actionTitle: `反杀心魔：${text.slice(0, 20)}`,
      statDelta: { WIL: 9, GOL: 3 },
      coins: 18,
      reply: `【离线裁决】漂亮！在冲动临界点硬生生刹住车，这才是真逆袭。重赏意志 +9、财富 +3、金币 +18！`,
    };
  }

  // 6. 极短纯寒暄判定为闲聊，其余默认判定为成果汇报结算
  if (
    text.length <= 12 &&
    /^(你好|在吗|哈喽|hi|hello|你是谁|干嘛呢|在不在)[？?！!。]*$/i.test(text)
  ) {
    return {
      intent: 'CHITCHAT',
      reply: `【离线裁决】系统在线。别客套，直接告诉我你刚干成了啥、又在哪里摸鱼了，或者现在想让我给你派什么任务（接上智谱免费 API Key 后裁决会更懂你）。`,
    };
  }

  const inferred = inferPositiveRewards(text);
  return {
    intent: 'CLAIM_DONE',
    isDemonSlay: false,
    actionTitle: inferred.title,
    statDelta: inferred.rewards,
    coins: inferred.coins,
    reply: `【离线裁决】实绩已核验入账！已为你自动匹配对应五维增量与金币赏金，继续保持手热推进下一关！`,
  };
}
