// ============================================================
// @apc/llm — 入口
// LLM 通信模块，所有 Agent 通过此模块调用 LLM
// ============================================================

import { loadConfig } from "./config.js";
import { callLLM } from "./client.js";
import type { LLMConfig, LLMRequest, LLMResponse, StreamCallback } from "./types.js";

export { LLMError, ConfigError } from "./types.js";
export type {
  LLMConfig,
  LLMRequest,
  LLMResponse,
  StreamCallback,
  ChatMessage,
  ToolDefinition,
  ToolCall,
  SystemMessage,
  UserMessage,
  AssistantMessage,
  ToolMessage,
  ChatRole,
} from "./types.js";

/**
 * LLM 通信模块
 *
 * 使用方式:
 *   const llm = createLLM("/path/to/project");
 *   const res = await llm.call({ agentRole: "chief", messages: [...] });
 */
export function createLLM(projectDir: string) {
  const config: LLMConfig = loadConfig(projectDir);

  return {
    /**
     * 调用 LLM
     *
     * @param request.agentRole - 角色名，匹配 llm.json 中 roles 配置
     * @param request.messages   - 对话消息
     * @param request.tools      - 可用工具定义
     * @param request.stream     - 是否流式
     *
     * 非流式: 返回完整 LLMResponse
     * 流式:  需要传入 onStream 回调接收文本增量
     */
    call(
      request: LLMRequest,
      onStream?: StreamCallback,
    ): Promise<LLMResponse> {
      return callLLM(config, request, onStream);
    },

    /** 获取当前配置（apiKey 已脱敏） */
    getConfig(): Omit<LLMConfig, "apiKey"> & { apiKey: string } {
      return {
        ...config,
        apiKey: config.apiKey.slice(0, 7) + "…" + config.apiKey.slice(-4),
      };
    },

    /** 重新加载配置 */
    reload(): void {
      const newConfig = loadConfig(projectDir);
      Object.assign(config, newConfig);
    },
  };
}

export type LLMInstance = ReturnType<typeof createLLM>;
