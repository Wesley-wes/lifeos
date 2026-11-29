import { SYSTEM_CONFIG } from '../config/systemConfig';
import type { LLMConfig } from '../types/system';

/** 常用 OpenAI 兼容接口一键预设 */
export const LLM_PROVIDER_PRESETS: {
  id: string;
  label: string;
  baseUrl: string;
  defaultModel: string;
}[] = [
  {
    id: 'zhipu',
    label: '智谱 BigModel (免费)',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4.7-flash',
  },
  {
    id: 'gemini',
    label: 'Google Gemini (免费)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek 官方',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
  },
  {
    id: 'siliconflow',
    label: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'deepseek/deepseek-chat-v3-0324',
  },
  {
    id: 'dashscope',
    label: '阿里云百炼',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
  },
  {
    id: 'kimi',
    label: 'Kimi (Moonshot)',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
  },
];

export interface ChatRequestMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** 读取本地 LLM 配置（localStorage 优先，未填项回退读取 .env.local） */
export function loadLLMConfig(): LLMConfig {
  const envBase = (import.meta.env.VITE_LLM_BASE_URL as string | undefined)?.trim() ?? '';
  const envKey = (import.meta.env.VITE_LLM_API_KEY as string | undefined)?.trim() ?? '';
  const envModel = (import.meta.env.VITE_LLM_MODEL as string | undefined)?.trim() ?? '';

  const fallback: LLMConfig = {
    baseUrl: envBase || 'https://open.bigmodel.cn/api/paas/v4',
    apiKey: envKey || '',
    model: envModel || 'glm-4.7-flash',
  };

  try {
    const raw = localStorage.getItem(SYSTEM_CONFIG.LLM_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LLMConfig>;
    return {
      baseUrl:
        typeof parsed.baseUrl === 'string'
          ? parsed.baseUrl.trim()
          : fallback.baseUrl,
      apiKey:
        typeof parsed.apiKey === 'string'
          ? parsed.apiKey.trim()
          : fallback.apiKey,
      model:
        typeof parsed.model === 'string'
          ? parsed.model.trim()
          : fallback.model,
    };
  } catch {
    return fallback;
  }
}

/** 保存 LLM 配置到 localStorage */
export function saveLLMConfig(config: LLMConfig): void {
  try {
    localStorage.setItem(
      SYSTEM_CONFIG.LLM_STORAGE_KEY,
      JSON.stringify({
        baseUrl: config.baseUrl.trim(),
        apiKey: config.apiKey.trim(),
        model: config.model.trim(),
      }),
    );
  } catch {
    // 忽略异常
  }
}

/** 判断当前是否已完整配置可用 LLM 凭据 */
export function isLLMConfigured(config: LLMConfig): boolean {
  return Boolean(
    config.baseUrl.trim() && config.apiKey.trim() && config.model.trim(),
  );
}

/** 智能归一化 OpenAI 兼容接口地址至 /chat/completions */
export function normalizeChatCompletionsUrl(rawBaseUrl: string): string {
  const trimmed = rawBaseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.endsWith('/chat/completions')) return trimmed;
  if (
    trimmed.endsWith('/v1') ||
    trimmed.endsWith('/v4') ||
    trimmed.endsWith('/openai')
  ) {
    return `${trimmed}/chat/completions`;
  }
  return `${trimmed}/v1/chat/completions`;
}

function isPlainJsonObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 从模型输出文本中稳健提取第一个完整可解析 JSON 对象（剥离 <think>、支持代码块与多段花括号回退） */
export function extractJsonObject<T>(rawText: string): T | null {
  const cleaned = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  // 1. 先尝试直接整体解析
  try {
    const parsed = JSON.parse(cleaned);
    if (isPlainJsonObject(parsed)) {
      return parsed as T;
    }
  } catch {
    // 继续匹配代码块
  }

  // 2. 尝试提取 ```json ... ``` 或 ``` ... ``` 代码块
  const fencedRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let fencedMatch: RegExpExecArray | null;
  while ((fencedMatch = fencedRegex.exec(cleaned)) !== null) {
    try {
      const parsed = JSON.parse(fencedMatch[1].trim());
      if (isPlainJsonObject(parsed)) {
        return parsed as T;
      }
    } catch {
      // 尝试下一个块
    }
  }

  // 3. 从左到右扫描所有平衡的 { ... } 片段并逐一尝试解析
  let cursor = 0;
  while (cursor < cleaned.length) {
    const startIdx = cleaned.indexOf('{', cursor);
    if (startIdx === -1) break;

    let depth = 0;
    let inString = false;
    let escaped = false;
    let closedAt = -1;

    for (let i = startIdx; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && inString) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0) {
            closedAt = i;
            break;
          }
        }
      }
    }

    if (closedAt !== -1) {
      const candidate = cleaned.slice(startIdx, closedAt + 1);
      try {
        const parsed = JSON.parse(candidate);
        if (isPlainJsonObject(parsed)) {
          return parsed as T;
        }
        cursor = startIdx + 1;
      } catch {
        cursor = startIdx + 1;
      }
    } else {
      break;
    }
  }

  return null;
}

/** 调用纯前端 OpenAI 兼容接口获取回复文本 */
export async function callLLMChat(
  config: LLMConfig,
  messages: ChatRequestMessage[],
  options?: { temperature?: number; timeoutMs?: number },
): Promise<string> {
  if (!isLLMConfigured(config)) {
    throw new Error('尚未配置 LLM API Key，请先在【系统设置】或绑定页填入接口信息。');
  }

  const endpoint = normalizeChatCompletionsUrl(config.baseUrl);
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? 45000,
  );

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim(),
        messages,
        temperature: options?.temperature ?? 0.7,
        stream: false,
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      if (resp.status === 401) {
        throw new Error('API Key 鉴权失败 (401)，请核对 Key 是否正确。');
      }
      if (resp.status === 402) {
        throw new Error('接口账户余额不足 (402)，请充值或切换服务商。');
      }
      if (resp.status === 404) {
        throw new Error(
          `端点或模型名不存在 (404)，请检查 Base URL 与模型名 "${config.model}"。`,
        );
      }
      throw new Error(
        `LLM 请求失败 (${resp.status})：${errBody.slice(0, 120) || resp.statusText}`,
      );
    }

    const data = (await resp.json()) as {
      choices?: {
        message?: { content?: string; reasoning_content?: string };
      }[];
    };
    const msg = data.choices?.[0]?.message;
    const content = msg?.content?.trim() || msg?.reasoning_content?.trim();
    if (!content) {
      throw new Error('模型返回内容为空，请重试或更换模型。');
    }
    return content;
  } catch (err) {
    if (
      (err instanceof DOMException || err instanceof Error) &&
      err.name === 'AbortError'
    ) {
      const effectiveTimeoutMs = options?.timeoutMs ?? 45000;
      throw new Error(
        `请求超时（超过 ${Math.round(effectiveTimeoutMs / 1000)} 秒），请检查网络或切换更快模型。`,
      );
    }
    if (err instanceof TypeError && err.message.includes('fetch')) {
      throw new Error(
        '网络或跨域 (CORS) 连接失败，请检查 Base URL 是否正确或支持浏览器直连。',
      );
    }
    throw err instanceof Error ? err : new Error(String(err));
  } finally {
    clearTimeout(timeoutId);
  }
}

/** 调用 LLM 并解析为结构化 JSON */
export async function callLLMJson<T>(
  config: LLMConfig,
  messages: ChatRequestMessage[],
  options?: { temperature?: number; timeoutMs?: number },
): Promise<T> {
  const raw = await callLLMChat(config, messages, options);
  const parsed = extractJsonObject<T>(raw);
  if (!parsed) {
    throw new Error('模型输出格式解析失败，请再试一次。');
  }
  return parsed;
}

/** 一键测试 LLM 接口连通性 */
export async function testLLMConnection(
  config: LLMConfig,
): Promise<{ ok: boolean; message: string }> {
  try {
    const reply = await callLLMChat(
      config,
      [
        {
          role: 'user',
          content: '请只回复“高维链路已接通”七个字。',
        },
      ],
      { temperature: 0.2, timeoutMs: 18000 },
    );
    return {
      ok: true,
      message: `连接成功！模型响应：${reply.replace(/<think>[\s\S]*?<\/think>/gi, '').trim().slice(0, 36)}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : '连接测试失败',
    };
  }
}
