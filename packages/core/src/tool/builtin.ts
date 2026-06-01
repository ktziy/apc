// ============================================================
// @apc/core — 内置工具
// ============================================================

import {
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
  statSync,
  mkdirSync,
} from "node:fs";
import { join, resolve, dirname } from "node:path";
import { execSync } from "node:child_process";
import type { Tool } from "./registry.js";
import type { AgentManager } from "../orchestrator/manager.js";
import type { MessageRouter } from "../orchestrator/router.js";
import { createMessage, userMessage } from "../protocol/message.js";
import { listTemplateIds, getTemplate } from "../agent/templates.js";

/** 项目工作目录 */
let projectRoot = "";

export function setProjectRoot(path: string): void {
  projectRoot = resolve(path);
}

function safePath(raw: string): string {
  const resolved = resolve(join(projectRoot, raw));
  if (!resolved.startsWith(projectRoot)) {
    throw new Error(`路径越界: ${raw}`);
  }
  return resolved;
}

// --------------- 工具定义 ---------------

export const builtinTools: Tool[] = [
  // ---- file_read ----
  {
    definition: {
      type: "function",
      function: {
        name: "file_read",
        description: "读取项目中的文件内容",
        parameters: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "相对于项目根目录的文件路径",
            },
            startLine: {
              type: "number",
              description: "开始行号（1-based），可选",
            },
            endLine: {
              type: "number",
              description: "结束行号（1-based），可选",
            },
          },
          required: ["path"],
        },
      },
    },
    allowedRoles: ["all"],
    async execute(params) {
      const p = safePath(params.path as string);
      if (!existsSync(p)) return { success: false, content: "", error: `文件不存在: ${params.path}` };
      if (statSync(p).isDirectory()) return { success: false, content: "", error: `${params.path} 是目录，不是文件。用 file_list 查看目录内容。` };
      const content = readFileSync(p, "utf-8");
      const lines = content.split("\n");
      const start = ((params.startLine as number) ?? 1) - 1;
      const end = (params.endLine as number) ?? lines.length;
      const slice = lines.slice(start, end).join("\n");
      return { success: true, content: slice };
    },
  },

  // ---- file_write ----
  {
    definition: {
      type: "function",
      function: {
        name: "file_write",
        description: "写入/创建项目中的文件",
        parameters: {
          type: "object",
          properties: {
            path: { type: "string", description: "相对于项目根目录的文件路径" },
            content: { type: "string", description: "要写入的内容" },
          },
          required: ["path", "content"],
        },
      },
    },
    allowedRoles: ["all"],
    async execute(params) {
      const p = safePath(params.path as string);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, params.content as string, "utf-8");
      return { success: true, content: `已写入: ${params.path}` };
    },
  },

  // ---- file_list ----
  {
    definition: {
      type: "function",
      function: {
        name: "file_list",
        description: "列出目录中的文件",
        parameters: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "相对于项目根目录的路径，默认根目录",
            },
          },
          required: [],
        },
      },
    },
    allowedRoles: ["all"],
    async execute(params) {
      const p = safePath((params.path as string) ?? ".");
      if (!existsSync(p)) return { success: false, content: "", error: `目录不存在: ${params.path}` };
      const entries = readdirSync(p, { withFileTypes: true });
      const lines = entries.map((e) => {
        const prefix = e.isDirectory() ? "[DIR]" : "[FILE]";
        return `${prefix}  ${e.name}`;
      });
      return { success: true, content: lines.join("\n") || "(空目录)" };
    },
  },

  // ---- file_search ----
  {
    definition: {
      type: "function",
      function: {
        name: "file_search",
        description: "在 .apc 目录的 Markdown 文件中全文搜索关键词",
        parameters: {
          type: "object",
          properties: {
            keyword: { type: "string", description: "搜索关键词" },
          },
          required: ["keyword"],
        },
      },
    },
    allowedRoles: ["all"],
    async execute(params) {
      const keyword = (params.keyword as string).toLowerCase();
      const searchDir = join(projectRoot, ".apc");
      if (!existsSync(searchDir)) {
        return { success: true, content: "未找到 .apc 目录" };
      }
      const results: string[] = [];
      searchDirRecursive(searchDir, keyword, results);
      return {
        success: true,
        content: results.length > 0 ? results.join("\n") : `未找到包含 "${params.keyword}" 的内容`,
      };
    },
  },

  // ---- shell_exec (仅 Lead+) ----
  {
    definition: {
      type: "function",
      function: {
        name: "shell_exec",
        description: "在项目目录中执行 shell 命令",
        parameters: {
          type: "object",
          properties: {
            command: {
              type: "string",
              description: "要执行的命令",
            },
          },
          required: ["command"],
        },
      },
    },
    allowedRoles: ["chief", "lead", "lead-frontend", "lead-backend", "lead-qa"],
    async execute(params) {
      try {
        const output = execSync(params.command as string, {
          cwd: projectRoot,
          timeout: 30_000,
          encoding: "utf-8",
          maxBuffer: 1024 * 1024,
        });
        return { success: true, content: output || "(执行成功，无输出)" };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { success: false, content: "", error: msg };
      }
    },
  },

  // ---- git_status (仅 Lead+) ----
  {
    definition: {
      type: "function",
      function: {
        name: "git_status",
        description: "查看 Git 仓库状态",
        parameters: {
          type: "object",
          properties: {},
          required: [],
        },
      },
    },
    allowedRoles: ["chief", "lead", "lead-frontend", "lead-backend", "lead-qa"],
    async execute() {
      try {
        const output = execSync("git status --short", {
          cwd: projectRoot,
          timeout: 10_000,
          encoding: "utf-8",
        });
        return { success: true, content: output || "(clean)" };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("not a git repository") || msg.includes("fatal:")) {
          return { success: true, content: "当前目录不是 Git 仓库" };
        }
        return { success: false, content: "", error: msg };
      }
    },
  },

  // ---- git_commit (仅 Lead+) ----
  {
    definition: {
      type: "function",
      function: {
        name: "git_commit",
        description: "提交代码到 Git",
        parameters: {
          type: "object",
          properties: {
            message: { type: "string", description: "提交信息" },
            files: {
              type: "array",
              items: { type: "string" },
              description: "要提交的文件路径列表",
            },
          },
          required: ["message"],
        },
      },
    },
    allowedRoles: ["chief", "lead", "lead-frontend", "lead-backend", "lead-qa"],
    async execute(params) {
      try {
        const files = (params.files as string[]) ?? ["."];
        execSync(`git add ${files.map((f) => JSON.stringify(f)).join(" ")}`, {
          cwd: projectRoot,
          timeout: 10_000,
        });
        execSync(`git commit -m ${JSON.stringify(params.message)}`, {
          cwd: projectRoot,
          timeout: 10_000,
          encoding: "utf-8",
        });
        return { success: true, content: `已提交: ${params.message}` };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("not a git repository") || msg.includes("fatal:")) {
          return { success: false, content: "", error: "当前目录不是 Git 仓库，无法提交" };
        }
        return { success: false, content: "", error: msg };
      }
    },
  },
];

// --------------- Agent 管理工具（需要 manager + router 上下文） ---------------

/**
 * 创建 Agent 管理工具（agent_create / agent_send / agent_list_templates）
 * 这些工具需要访问 AgentManager 和 MessageRouter，通过闭包注入。
 * 在 Gateway.initEngine() 中调用，注册到 manager.registry。
 */
export function createManagerTools(
  manager: AgentManager,
  router: MessageRouter,
  onChildReply?: (from: string, content: string) => void,
): Tool[] {
  return [
    // ---- agent_create ----
    {
      definition: {
        type: "function",
        function: {
          name: "agent_create",
          description:
            "创建新的子 Agent。你必须传入自己的 ID 作为 parent（可从系统提示中的身份信息获取）。",
          parameters: {
            type: "object",
            properties: {
              template: {
                type: "string",
                description: "Agent 模板 ID，可用 agent_list_templates 查看可选项",
              },
              parent: {
                type: "string",
                description: "上级 Agent ID（即你自己），例如 chief-01",
              },
            },
            required: ["template", "parent"],
          },
        },
      },
      allowedRoles: [
        "chief",
        "lead-frontend",
        "lead-backend",
        "lead-qa",
      ],
      async execute(params) {
        const template = params.template as string;
        const parent = params.parent as string;

        if (!manager.get(parent)) {
          return {
            success: false,
            content: "",
            error: `上级 Agent 不存在: ${parent}`,
          };
        }

        try {
          const agent = manager.createChild(template, parent);
          return {
            success: true,
            content: `✅ 已创建 Agent: ${agent.id}（模板: ${agent.template}），上级: ${parent}`,
          };
        } catch (err) {
          return {
            success: false,
            content: "",
            error: err instanceof Error ? err.message : String(err),
          };
        }
      },
    },

    // ---- agent_send ----
    {
      definition: {
        type: "function",
        function: {
          name: "agent_send",
          description:
            "发送消息给另一个 Agent 并获取回复。你需要传入自己的 ID 作为 from。",
          parameters: {
            type: "object",
            properties: {
              from: {
                type: "string",
                description: "发送方 Agent ID（你自己），例如 chief-01",
              },
              to: {
                type: "string",
                description: "接收方 Agent ID，例如 lead-frontend-01",
              },
              content: {
                type: "string",
                description: "消息内容",
              },
            },
            required: ["from", "to", "content"],
          },
        },
      },
      allowedRoles: [
        "chief",
        "lead-frontend",
        "lead-backend",
        "lead-qa",
      ],
      async execute(params) {
        const fromId = params.from as string;
        const toId = params.to as string;
        const content = params.content as string;

        if (!manager.get(fromId)) {
          return {
            success: false,
            content: "",
            error: `发送方 Agent 不存在: ${fromId}`,
          };
        }

        const msg = userMessage(
          `agent:${fromId}`,
          `agent:${toId}`,
          manager.projectId,
          content,
        );

        const result = await router.route(msg);

        if (result.error) {
          return { success: false, content: "", error: result.error };
        }

        if (result.reply) {
          const replyContent =
            (result.reply.payload.content as string) ?? "(无回复)";
          // 实时推送到前端（不等整个 chat 结束）
          onChildReply?.(result.reply.from, replyContent);
          // 同时收集到 manager 供 Gateway flush（兜底）
          manager.addChildReply(result.reply.from, replyContent);
          return {
            success: true,
            content: `📩 回复来自 ${result.reply.from}:\n${replyContent}`,
          };
        }

        return { success: true, content: "消息已发送（无回复）" };
      },
    },

    // ---- agent_list_templates ----
    {
      definition: {
        type: "function",
        function: {
          name: "agent_list_templates",
          description: "列出所有可创建的 Agent 模板及其层级",
          parameters: {
            type: "object",
            properties: {},
            required: [],
          },
        },
      },
      allowedRoles: ["all"],
      async execute() {
        const ids = listTemplateIds();
        const lines: string[] = ["可用的 Agent 模板:"];
        for (const id of ids) {
          const tmpl = getTemplate(id);
          if (!tmpl) continue;
          const levelLabel =
            tmpl.level === 0
              ? "L0-首席"
              : tmpl.level === 1
                ? "L1-主管"
                : tmpl.level === 2
                  ? "L2-开发"
                  : "独立";
          const children =
            tmpl.allowedChildren.length > 0
              ? ` → 可创建: ${tmpl.allowedChildren.join(", ")}`
              : "";
          lines.push(
            `- \`${id}\` [${levelLabel}] ${tmpl.name}${children}`,
          );
        }
        return { success: true, content: lines.join("\n") };
      },
    },
  ];
}

// --------------- 递归搜索 ---------------

function searchDirRecursive(
  dir: string,
  keyword: string,
  results: string[],
  maxFiles = 20,
): void {
  if (results.length >= maxFiles) return;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (results.length >= maxFiles) return;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      searchDirRecursive(full, keyword, results, maxFiles);
    } else if (entry.name.endsWith(".md")) {
      try {
        const content = readFileSync(full, "utf-8");
        if (content.toLowerCase().includes(keyword)) {
          const lines = content.split("\n");
          const hits = lines
            .map((l, i) => ({ line: l, idx: i }))
            .filter(({ line }) => line.toLowerCase().includes(keyword))
            .slice(0, 3);
          for (const hit of hits) {
            results.push(
              `${full.replace(projectRoot, "")}:${hit.idx + 1}: ${hit.line.trim().slice(0, 120)}`,
            );
          }
        }
      } catch {
        // skip unreadable
      }
    }
  }
}
