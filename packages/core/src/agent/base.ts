// ============================================================
// @apc/core — Agent 基类
// ============================================================

import type { LLMInstance, ChatMessage, ToolDefinition } from "@apc/llm";
import type { Message } from "../protocol/message.js";
import {
  createMessage,
  taskSubmit,
  userMessage as userMsg,
} from "../protocol/message.js";
import {
  appendMessage,
  loadRecentMessages,
  saveAgentState,
  type AgentState,
} from "../store/file-store.js";
import { ToolRegistry } from "../tool/registry.js";

// --------------- Agent 配置 ---------------

export interface AgentConfig {
  id: string;
  template: string;
  parent: string | null;
  systemPrompt: string;
  projectId: string;
  projectDir: string;
  llm: LLMInstance;
  registry: ToolRegistry;
}

// --------------- Agent 状态 ---------------

export type AgentStatus = "idle" | "working" | "waiting_review";

// --------------- Agent 类 ---------------

export class Agent {
  readonly id: string;
  readonly template: string;
  readonly parent: string | null;
  readonly children: string[] = [];
  readonly projectId: string;
  private systemPrompt: string;
  private projectDir: string;
  private llm: LLMInstance;
  private registry: ToolRegistry;
  status: AgentStatus = "idle";
  private messageQueue: Message[] = [];

  /** 角色名（从 template 推断，用于 LLM 配置匹配） */
  get role(): string {
    return this.template;
  }

  constructor(config: AgentConfig) {
    this.id = config.id;
    this.template = config.template;
    this.parent = config.parent;
    this.systemPrompt = config.systemPrompt;
    this.projectId = config.projectId;
    this.projectDir = config.projectDir;
    this.llm = config.llm;
    this.registry = config.registry;
  }

  // --------------- 生命周期 ---------------

  /** 恢复历史状态 */
  restore(state: AgentState): void {
    this.status = state.status;
  }

  /** 保存当前状态到文件 */
  save(): void {
    saveAgentState(this.dotDir(), {
      id: this.id,
      template: this.template,
      parent: this.parent,
      children: this.children,
      tasks: [],
      status: this.status,
      lastActive: new Date().toISOString(),
    });
  }

  // --------------- 消息处理 ---------------

  /**
   * 处理一条消息，返回回复
   * 内部执行 tool-calling 循环
   */
  async handleMessage(msg: Message): Promise<Message> {
    // 保存接收到的消息
    appendMessage(this.dotDir(), this.id, msg);

    // 如果是审核通过，唤醒等待中的 agent
    if (msg.type === "task_review") {
      const verdict = msg.payload.verdict as string;
      if (verdict === "pass") {
        this.status = "idle";
      }
    }

    this.status = "working";
    const response = await this.runLoop(msg);
    this.status = "idle";
    this.save();

    return response;
  }

  /**
   * 发送消息到另一个 Agent
   */
  sendMessage(
    to: string,
    type: Message["type"],
    payload: Record<string, unknown>,
    parentTaskId?: string,
    replyTo?: string,
  ): Message {
    const msg = createMessage({
      from: `agent:${this.id}`,
      to,
      type,
      payload,
      projectId: this.projectId,
      parentTaskId,
      replyTo,
    });
    appendMessage(this.dotDir(), this.id, msg);
    return msg;
  }

  // --------------- 内部 ---------------

  /**
   * tool-calling 循环
   * 最多 10 轮迭代，防止死循环
   */
  private async runLoop(triggerMsg: Message, maxIter = 15): Promise<Message> {
    const history = this.buildHistory();
    const userTurn = this.messageToChatMessage(triggerMsg);

    // 注入 Agent 身份信息
    const identityInfo = [
      `\n---`,
      `## 你的身份`,
      `- ID: \`${this.id}\``,
      `- 角色模板: \`${this.template}\``,
      `- 上级: \`${this.parent ?? "无（顶层）"}\``,
      `- 项目ID: \`${this.projectId}\``,
      ``,
      `> 你可以用 \`agent_create\` 创建下级 Agent，用 \`agent_send\` 给其他 Agent 发消息。`,
      `> 用 \`agent_list_templates\` 查看可创建的 Agent 模板。`,
    ].join("\n");

    const messages: ChatMessage[] = [
      { role: "system", content: this.systemPrompt + identityInfo },
      ...history,
      userTurn,
    ];

    const tools: ToolDefinition[] =
      this.registry.getDefinitions(this.template);

    let iterations = 0;

    console.log(`[agent:${this.id}] runLoop start, tools: ${tools.map(t => t.function.name).join(", ")}`);

    while (iterations < maxIter) {
      iterations++;

      console.log(`[agent:${this.id}] LLM call #${iterations}`);
      const res = await this.llm.call({
        agentRole: this.role,
        messages,
        tools: tools.length > 0 ? tools : undefined,
      });

      console.log(`[agent:${this.id}] LLM response: hasContent=${!!res.content}, toolCalls=${res.toolCalls?.length ?? 0}`, res.toolCalls?.map(tc => tc.name));

      // 有工具调用 → 执行 → 循环
      if (res.toolCalls && res.toolCalls.length > 0) {
        // 添加 assistant 消息（含 tool_calls）
        messages.push({
          role: "assistant",
          content: res.content,
          tool_calls: res.toolCalls.map((tc) => ({
            id: tc.callId,
            type: "function" as const,
            function: {
              name: tc.name,
              arguments: JSON.stringify(tc.arguments),
            },
          })),
        });

        // 执行每个工具
        for (const tc of res.toolCalls) {
          console.log(`[agent:${this.id}] exec tool: ${tc.name}(${JSON.stringify(tc.arguments).slice(0, 80)})`);
          const result = await this.registry.execute(tc.name, tc.arguments);
          console.log(`[agent:${this.id}] tool result: ${tc.name} success=${result.success}`, result.success ? result.content.slice(0, 80) : result.error);
          messages.push({
            role: "tool",
            content: result.success
              ? result.content
              : `错误: ${result.error}`,
            tool_call_id: tc.callId,
          });
        }

        continue;
      }

      // 纯文本回复
      const replyMsg = userMsg(
        `agent:${this.id}`,
        triggerMsg.from,
        this.projectId,
        res.content ?? "(无回复)",
        triggerMsg.id,
      );
      appendMessage(this.dotDir(), this.id, replyMsg);
      return replyMsg;
    }

    // 超过最大迭代
    const fallback = userMsg(
      `agent:${this.id}`,
      triggerMsg.from,
      this.projectId,
      "⚠️ 达到最大工具调用轮次，已停止。",
      triggerMsg.id,
    );
    appendMessage(this.dotDir(), this.id, fallback);
    return fallback;
  }

  /** 构建历史消息（最近 N 条） */
  private buildHistory(): ChatMessage[] {
    const msgs = loadRecentMessages(this.dotDir(), this.id, 30);
    return msgs.map((m) => this.messageToChatMessage(m));
  }

  /** 将内部 Message 转为 LLM 可消费的 ChatMessage */
  private messageToChatMessage(msg: Message): ChatMessage {
    const isMe = msg.from === `agent:${this.id}`;
    const content = this.payloadToText(msg);

    if (isMe) {
      return { role: "assistant", content };
    }
    return { role: "user", content };
  }

  /** 将不同消息类型的 payload 转为可读文本 */
  private payloadToText(msg: Message): string {
    switch (msg.type) {
      case "task_assign":
        return `📋 **新任务**: ${msg.payload.title}\n` +
          `**任务ID**: ${msg.payload.taskId}\n` +
          `**描述**: ${msg.payload.description}`;

      case "task_submit":
        return `📤 **任务提交**: ${msg.payload.taskId}\n` +
          `**摘要**: ${msg.payload.summary}`;

      case "task_review":
        return `📝 **审核结果**: ${msg.payload.verdict}\n` +
          `**任务ID**: ${msg.payload.taskId}\n` +
          `**意见**: ${msg.payload.comments}`;

      case "user_message":
        return (msg.payload.content as string) ?? "";

      case "spec_update":
        return `📄 **文档更新**: ${msg.payload.title}\n` +
          `**分类**: ${msg.payload.category}\n` +
          `**变更**: ${msg.payload.changes}`;

      case "report":
        return (msg.payload.content as string) ?? JSON.stringify(msg.payload);

      case "query":
        return (msg.payload.question as string) ?? JSON.stringify(msg.payload);

      default:
        return JSON.stringify(msg.payload);
    }
  }

  private dotDir(): string {
    return `${this.projectDir}/.apc`;
  }
}
