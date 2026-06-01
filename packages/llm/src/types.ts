// ============================================================
// @apc/llm — 类型定义
// OpenAI 兼容的 Chat Completions 协议类型
// ============================================================

/** LLM 配置文件结构 (llm.json) */
export interface LLMConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  defaults?: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
  };
  /** 按角色覆盖模型/参数 */
  roles?: Record<string, RoleConfig>;
}

export interface RoleConfig {
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

// --------------- OpenAI 协议消息类型 ---------------

export type ChatRole = "system" | "user" | "assistant" | "tool";

export interface SystemMessage {
  role: "system";
  content: string;
}

export interface UserMessage {
  role: "user";
  content: string | ContentPart[];
}

export interface AssistantMessage {
  role: "assistant";
  content: string | null;
  tool_calls?: ToolCall[];
}

export interface ToolMessage {
  role: "tool";
  content: string;
  tool_call_id: string;
}

export type ChatMessage =
  | SystemMessage
  | UserMessage
  | AssistantMessage
  | ToolMessage;

export interface ContentPart {
  type: "text";
  text: string;
}

// --------------- 函数调用 ---------------

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string; // JSON string
  };
}

// --------------- LLM Module 对外接口 ---------------

/** Agent 调用 LLM 的请求 */
export interface LLMRequest {
  /** Agent 角色名，用于匹配 roles 配置 */
  agentRole: string;
  /** 对话消息（包含 system prompt + 历史 + 新消息） */
  messages: ChatMessage[];
  /** 可用工具列表 */
  tools?: ToolDefinition[];
  /** 是否流式返回（默认 false） */
  stream?: boolean;
}

/** LLM 返回结果 */
export interface LLMResponse {
  content: string | null;
  toolCalls?: Array<{
    name: string;
    arguments: Record<string, unknown>;
    callId: string;
  }>;
  finishReason: "stop" | "tool_calls" | "length" | "content_filter";
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
}

/** llm.call() 的流式回调 */
export type StreamCallback = (chunk: string) => void;

// --------------- 错误类型 ---------------

export class LLMError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public responseBody?: string,
  ) {
    super(message);
    this.name = "LLMError";
  }
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}
