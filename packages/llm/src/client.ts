// ============================================================
// @apc/llm — HTTP 客户端
// 仅支持 OpenAI Chat Completions 兼容接口
// ============================================================

import type {
  LLMRequest,
  LLMResponse,
  LLMConfig,
  RoleConfig,
  ChatMessage,
  ToolDefinition,
  StreamCallback,
  ToolCall,
} from "./types.js";
import { LLMError } from "./types.js";

/**
 * 调用 LLM API
 */
export async function callLLM(
  config: LLMConfig,
  request: LLMRequest,
  onStream?: StreamCallback,
): Promise<LLMResponse> {
  const roleCfg = getRoleConfig(config, request.agentRole);
  const url = normalizeBaseUrl(config.baseUrl) + "/v1/chat/completions";

  const body = buildRequestBody(config, roleCfg, request);
  const stream = request.stream ?? false;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.apiKey}`,
  };

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (err) {
    throw new LLMError(
      `LLM 请求失败: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (!response.ok) {
    const text = await response.text().catch(() => "(无法读取响应体)");
    throw new LLMError(
      `LLM API 返回错误 ${response.status}`,
      response.status,
      text,
    );
  }

  // 流式处理
  if (stream && onStream && response.body) {
    return processStream(response.body, onStream);
  }

  // 非流式处理
  const data = (await response.json()) as Record<string, unknown>;
  return parseResponse(data);
}

// --------------- 内部函数 ---------------

function getRoleConfig(
  config: LLMConfig,
  role: string,
): RoleConfig | undefined {
  return config.roles?.[role];
}

/** 去掉末尾 /v1 等路径，确保统一拼接 */
function normalizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, "").replace(/\/v1$/, "").replace(/\/v1\/$/, "");
}

function buildRequestBody(
  config: LLMConfig,
  roleCfg: RoleConfig | undefined,
  request: LLMRequest,
): Record<string, unknown> {
  const model = roleCfg?.model ?? config.model;
  const temperature =
    roleCfg?.temperature ?? config.defaults?.temperature ?? 0.7;
  const maxTokens = roleCfg?.maxTokens ?? config.defaults?.maxTokens ?? 4096;

  const body: Record<string, unknown> = {
    model,
    messages: request.messages,
    temperature,
    max_tokens: maxTokens,
  };

  if (config.defaults?.topP !== undefined) {
    body.top_p = config.defaults.topP;
  }

  if (request.tools && request.tools.length > 0) {
    body.tools = request.tools;
  }

  if (request.stream) {
    body.stream = true;
    body.stream_options = { include_usage: true };
  }

  return body;
}

/** 解析非流式响应 */
function parseResponse(data: Record<string, unknown>): LLMResponse {
  const choices = data.choices as Array<Record<string, unknown>> | undefined;
  const choice = choices?.[0];
  const message = choice?.message as Record<string, unknown> | undefined;

  const content = (message?.content as string) ?? null;
  const finishReason =
    (choice?.finish_reason as LLMResponse["finishReason"]) ?? "stop";

  // 解析 tool_calls
  const rawToolCalls = message?.tool_calls as ToolCall[] | undefined;
  const toolCalls = rawToolCalls?.map((tc) => ({
    name: tc.function.name,
    arguments: safeParseJSON(tc.function.arguments),
    callId: tc.id,
  }));

  const usage = data.usage as Record<string, number> | undefined;
  return {
    content,
    toolCalls,
    finishReason,
    usage: {
      inputTokens: usage?.prompt_tokens ?? 0,
      outputTokens: usage?.completion_tokens ?? 0,
    },
  };
}

/** 处理 SSE 流式响应 */
async function processStream(
  body: ReadableStream<Uint8Array>,
  onStream: StreamCallback,
): Promise<LLMResponse> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let fullContent = "";
  let finishReason: LLMResponse["finishReason"] = "stop";
  let usage = { inputTokens: 0, outputTokens: 0 };
  const rawToolCalls: Map<number, { id: string; name: string; args: string }> =
    new Map();

  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const jsonStr = line.slice(6).trim();
      if (jsonStr === "[DONE]") continue;

      let data: Record<string, unknown>;
      try {
        data = JSON.parse(jsonStr);
      } catch {
        continue;
      }

      const choices = data.choices as Array<Record<string, unknown>> | undefined;
      if (!choices?.length) continue;

      const delta = choices[0]!.delta as Record<string, unknown> | undefined;
      if (!delta) continue;

      // 文本增量
      if (delta.content) {
        const chunk = delta.content as string;
        fullContent += chunk;
        onStream(chunk);
      }

      // 工具调用增量
      const tcArr = delta.tool_calls as Array<Record<string, unknown>> | undefined;
      if (tcArr) {
        for (const tc of tcArr) {
          const idx = tc.index as number;
          if (!rawToolCalls.has(idx)) {
            rawToolCalls.set(idx, {
              id: (tc.id as string) ?? "",
              name: "",
              args: "",
            });
          }
          const entry = rawToolCalls.get(idx)!;
          if (tc.id) entry.id = tc.id as string;
          if (tc.function) {
            const fn = tc.function as Record<string, unknown>;
            if (fn.name) entry.name = (entry.name + (fn.name as string));
            if (fn.arguments) entry.args += fn.arguments as string;
          }
        }
      }

      if (choices[0]!.finish_reason) {
        finishReason = choices[0]!.finish_reason as LLMResponse["finishReason"];
      }

      if (data.usage) {
        const u = data.usage as Record<string, number>;
        usage = {
          inputTokens: u.prompt_tokens ?? usage.inputTokens,
          outputTokens: u.completion_tokens ?? usage.outputTokens,
        };
      }
    }
  }

  const toolCalls = [...rawToolCalls.values()]
    .filter((tc) => tc.name)
    .map((tc) => ({
      name: tc.name,
      arguments: safeParseJSON(tc.args),
      callId: tc.id,
    }));

  return {
    content: fullContent || null,
    toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
    finishReason,
    usage,
  };
}

function safeParseJSON(raw: string): Record<string, unknown> {
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return { _raw: raw };
  }
}
