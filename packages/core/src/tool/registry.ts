// ============================================================
// @apc/core — 工具注册表
// ============================================================

import type { ToolDefinition } from "@apc/llm";

// --------------- 工具类型 ---------------

export interface Tool {
  /** 工具元数据（给 LLM 看） */
  definition: ToolDefinition;
  /** 执行函数 */
  execute(params: Record<string, unknown>): Promise<ToolResult>;
  /** 哪些角色可用（"all" 表示全部） */
  allowedRoles: string[];
}

export interface ToolResult {
  success: boolean;
  content: string;
  error?: string;
}

// --------------- 注册表 ---------------

export class ToolRegistry {
  private tools = new Map<string, Tool>();

  register(tool: Tool): void {
    this.tools.set(tool.definition.function.name, tool);
  }

  registerAll(tools: Tool[]): void {
    for (const t of tools) {
      this.register(t);
    }
  }

  /**
   * 获取某个角色可用的工具定义列表（给 LLM 用）
   */
  getDefinitions(role: string): ToolDefinition[] {
    const defs: ToolDefinition[] = [];
    for (const tool of this.tools.values()) {
      if (
        tool.allowedRoles.includes("all") ||
        tool.allowedRoles.includes(role)
      ) {
        defs.push(tool.definition);
      }
    }
    return defs;
  }

  /**
   * 执行工具
   */
  async execute(
    name: string,
    params: Record<string, unknown>,
  ): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      return { success: false, content: "", error: `未知工具: ${name}` };
    }
    return tool.execute(params);
  }
}
