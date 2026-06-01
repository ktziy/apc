// ============================================================
// @apc/core — 消息路由
// 负责消息投递 + 审核链执行
// ============================================================

import type { Message } from "../protocol/message.js";
import type { Agent } from "../agent/base.js";
import type { AgentManager } from "./manager.js";

// --------------- 路由结果 ---------------

export interface RouteResult {
  /** 处理后的回复消息（Agent 返回的） */
  reply?: Message;
  /** 路由过程中产生的副作用消息（如转发给上级） */
  sideEffects?: Message[];
  /** 错误信息 */
  error?: string;
}

// --------------- Router ---------------

export class MessageRouter {
  private manager: AgentManager;

  constructor(manager: AgentManager) {
    this.manager = manager;
  }

  /**
   * 路由一条消息到目标 Agent
   */
  async route(msg: Message): Promise<RouteResult> {
    const sideEffects: Message[] = [];

    // 广播
    if (msg.to === "broadcast") {
      return this.broadcast(msg);
    }

    // 从用户发给 Chief / 指定 Agent
    if (msg.from === "user") {
      return this.routeFromUser(msg);
    }

    // Agent 发给用户 ← 直接投递，无需路由
    if (msg.to === "user") {
      return { reply: msg };
    }

    // Agent 间通信
    const targetId = this.stripAgentPrefix(msg.to);
    const target = this.manager.get(targetId);
    if (!target) {
      return { error: `目标 Agent 不存在: ${targetId}` };
    }

    // 审核链检查
    if (msg.type === "task_submit") {
      const fromId = this.stripAgentPrefix(msg.from);
      const parent = this.manager.getParent(fromId);
      if (parent && msg.to !== `agent:${parent.id}`) {
        sideEffects.push(
          parent.sendMessage(
            `agent:${parent.id}`,
            "system_event",
            {
              warning: `${msg.from} 提交了任务但未发送给直属上级 ${parent.id}`,
            },
            msg.parentTaskId,
          ),
        );
      }
    }

    const reply = await target.handleMessage(msg);
    return { reply, sideEffects: sideEffects.length > 0 ? sideEffects : undefined };
  }

  /** 去掉 "agent:" 前缀 */
  private stripAgentPrefix(id: string): string {
    return id.startsWith("agent:") ? id.slice(6) : id;
  }

  /**
   * 处理来自用户的消息
   */
  private async routeFromUser(msg: Message): Promise<RouteResult> {
    // 如果指定了目标 Agent，直接发给它
    if (msg.to.startsWith("agent:")) {
      const targetId = msg.to.slice(6); // 去掉 "agent:" 前缀
      const target = this.manager.get(targetId);
      if (!target) {
        return { error: `目标 Agent 不存在: ${targetId}` };
      }
      const reply = await target.handleMessage(msg);
      return { reply };
    }

    // 默认发给 Chief
    const chiefs = this.manager.getByTemplate("chief");
    if (chiefs.length === 0) {
      return { error: "项目未初始化：没有 Chief Agent。请先运行 initProject()" };
    }

    const chief = chiefs[0]!;
    const reply = await chief.handleMessage(msg);
    return { reply };
  }

  /**
   * 广播消息给所有 Agent
   */
  private broadcast(msg: Message): RouteResult {
    const sideEffects: Message[] = [];
    for (const agent of this.manager.getAll()) {
      // 广播者自己不收
      if (`agent:${agent.id}` === msg.from) continue;
      agent.sendMessage(
        `agent:${agent.id}`,
        msg.type,
        msg.payload,
        msg.parentTaskId,
        msg.id,
      );
    }
    return { sideEffects };
  }
}
