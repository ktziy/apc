// ============================================================
// @apc/core — Agent 管理器
// 维护 Agent 实例的树状层级结构
// ============================================================

import type { LLMInstance } from "@apc/llm";
import { Agent } from "../agent/base.js";
import type { AgentConfig } from "../agent/base.js";
import { getTemplate } from "../agent/templates.js";
import type { AgentTemplate } from "../agent/templates.js";
import { ToolRegistry } from "../tool/registry.js";
import { builtinTools, setProjectRoot } from "../tool/builtin.js";
import {
  saveAgentState,
  loadAgentState,
  type AgentState,
} from "../store/file-store.js";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// --------------- 类型 ---------------

export interface AgentInfo {
  id: string;
  template: string;
  name: string;       // 模板名
  level: number;      // 0=Chief, 1=Lead, 2=Dev, 99=独立
  parent: string | null;
  children: string[];
  status: string;
}

export interface TreeInfo {
  agents: AgentInfo[];
  root: string;       // Chief 的 id
}

// --------------- AgentManager ---------------

export class AgentManager {
  /** 所有已创建的 Agent 实例 */
  private agents = new Map<string, Agent>();
  readonly projectId: string;
  private projectDir: string;
  private dotDir: string;
  private llm: LLMInstance;
  private registry: ToolRegistry;

  /** 子 Agent 回复收集器（每次 chat 处理完后由 Gateway flush） */
  private childReplies: { from: string; content: string }[] = [];

  constructor(projectId: string, projectDir: string, llm: LLMInstance) {
    this.projectId = projectId;
    this.projectDir = projectDir;
    this.dotDir = `${projectDir}/.apc`;
    this.llm = llm;

    setProjectRoot(projectDir);
    this.registry = new ToolRegistry();
    this.registry.registerAll(builtinTools);
  }

  // --------------- 创建 ---------------

  /**
   * 初始化项目：创建 Chief + Spec
   */
  initProject(): { chief: Agent; info: Agent } {
    const chief = this.spawn("chief", null);
    const info = this.spawn("info", null);
    return { chief, info };
  }

  /**
   * 从模板创建一个 Agent
   * @param templateId 模板 ID
   * @param parentId   上级 Agent ID（null 表示顶层）
   */
  spawn(templateId: string, parentId: string | null): Agent {
    const tmpl = getTemplate(templateId);
    if (!tmpl) {
      throw new Error(`未知模板: ${templateId}`);
    }

    // 生成唯一 ID
    const instanceNum = this.countByTemplate(templateId) + 1;
    const id = `${templateId}-${String(instanceNum).padStart(2, "0")}`;

    // 检查是否已存在
    if (this.agents.has(id)) {
      throw new Error(`Agent 已存在: ${id}`);
    }

    const agent = new Agent({
      id,
      template: templateId,
      parent: parentId,
      systemPrompt: tmpl.systemPrompt,
      projectId: this.projectId,
      projectDir: this.projectDir,
      llm: this.llm,
      registry: this.registry,
    });

    // 恢复之前的状态（如果存在）
    const savedState = loadAgentState(this.dotDir, id);
    if (savedState) {
      agent.restore(savedState);
      agent.children.push(...savedState.children);
    }

    this.agents.set(id, agent);

    // 创建 agent 记忆目录
    const memoryDir = join(this.projectDir, ".apc", "memory", id);
    if (!existsSync(memoryDir)) {
      mkdirSync(memoryDir, { recursive: true });
    }

    // 更新父 Agent 的 children 列表
    if (parentId) {
      const parent = this.agents.get(parentId);
      if (parent && !parent.children.includes(id)) {
        parent.children.push(id);
      }
    }

    agent.save();
    return agent;
  }

  /**
   * Chief 动态创建下级 Agent
   * @param templateId 模板 ID
   * @param parentId   上级（Chief 或 Lead）
   */
  createChild(templateId: string, parentId: string): Agent {
    const parent = this.get(parentId);
    if (!parent) throw new Error(`上级不存在: ${parentId}`);

    const tmpl = getTemplate(templateId);
    if (!tmpl) throw new Error(`未知模板: ${templateId}`);

    // 检查父级是否允许创建此类型的下级
    const parentTmpl = getTemplate(parent.template);
    if (
      parentTmpl &&
      parentTmpl.allowedChildren.length > 0 &&
      !parentTmpl.allowedChildren.includes(templateId)
    ) {
      throw new Error(
        `${parent.template} 不允许创建 ${templateId} 类型的下级。` +
          `允许: ${parentTmpl.allowedChildren.join(", ")}`,
      );
    }

    return this.spawn(templateId, parentId);
  }

  // --------------- 查询 ---------------

  get(id: string): Agent | undefined {
    return this.agents.get(id);
  }

  getByTemplate(templateId: string): Agent[] {
    const result: Agent[] = [];
    for (const agent of this.agents.values()) {
      if (agent.template === templateId) result.push(agent);
    }
    return result;
  }

  /**
   * 获取某个 Agent 的所有下级（直接）
   */
  getChildren(parentId: string): Agent[] {
    const parent = this.agents.get(parentId);
    if (!parent) return [];
    return parent.children
      .map((cid) => this.agents.get(cid))
      .filter(Boolean) as Agent[];
  }

  /**
   * 获取树状结构信息（供前端渲染）
   */
  getTree(): TreeInfo {
    const agents: AgentInfo[] = [];
    let root = "";

    for (const [, agent] of this.agents) {
      const tmpl = getTemplate(agent.template);
      agents.push({
        id: agent.id,
        template: agent.template,
        name: tmpl?.name ?? agent.template,
        level: tmpl?.level ?? 99,
        parent: agent.parent,
        children: agent.children,
        status: agent.status,
      });
      if (agent.parent === null) root = agent.id;
    }

    return { agents, root };
  }

  /** 全部 Agent */
  getAll(): Agent[] {
    return [...this.agents.values()];
  }

  /** 注册额外工具 */
  registerTools(tools: import("../tool/registry.js").Tool[]): void {
    this.registry.registerAll(tools);
  }

  /** 收集子 Agent 回复（agent_send 调用后写入） */
  addChildReply(from: string, content: string): void {
    this.childReplies.push({ from, content });
  }

  /** 取出并清空所有收集到的子 Agent 回复 */
  flushReplies(): { from: string; content: string }[] {
    const msgs = [...this.childReplies];
    this.childReplies = [];
    return msgs;
  }

  // --------------- 层级辅助 ---------------

  /**
   * 获取审核链：从当前 Agent 向上到 Chief 的路径
   */
  getReviewChain(agentId: string): Agent[] {
    const chain: Agent[] = [];
    let current = this.agents.get(agentId);
    while (current) {
      chain.push(current);
      if (current.parent) {
        current = this.agents.get(current.parent);
      } else {
        break;
      }
    }
    return chain;
  }

  /**
   * 获取某 Agent 的直属上级
   */
  getParent(agentId: string): Agent | undefined {
    const agent = this.agents.get(agentId);
    if (!agent?.parent) return undefined;
    return this.agents.get(agent.parent);
  }

  /**
   * 获取子树（某 Agent 及其所有后代）
   */
  getSubtree(agentId: string): Agent[] {
    const result: Agent[] = [];
    const visit = (id: string) => {
      const a = this.agents.get(id);
      if (!a) return;
      result.push(a);
      for (const cid of a.children) visit(cid);
    };
    visit(agentId);
    return result;
  }

  // --------------- 统计 ---------------

  count(): number {
    return this.agents.size;
  }

  private countByTemplate(templateId: string): number {
    let count = 0;
    for (const agent of this.agents.values()) {
      if (agent.template === templateId) count++;
    }
    return count;
  }
}
