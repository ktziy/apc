# Forge — 多智能体协作开发系统 架构设计文档

> 版本: v2.1 | 日期: 2026-05-31 | 状态: 确认中

---

## 〇、技术决策（已定）

| 决策 | 结论 |
|------|------|
| 语言 | TypeScript 全栈 |
| 包管理 | pnpm workspace 单仓库 |
| LLM 接入 | 独立模块 + OpenAI 兼容接口 |
| 打包 | Electron → .exe / .dmg / .AppImage |
| 搜索 | P0-P2 全文搜索，P6 可加入本地向量引擎 |

---

## 一、核心约束

- **零外部依赖**：最终打包为独立可执行文件，用户无需安装数据库、运行时、任何服务
- **文件即数据库**：所有数据以文件形式存在项目目录内
- **开发者视角**：OpenClaw + Nex 是构建者，Forge 是被构建的独立产品

---

## 二、总体架构

```
┌──────────────────────────────────────────────┐
│                GUI (独立桌面应用)                │
│   树状图 · 聊天面板 · 代码查看 · 审核面板         │
│               React + Electron                │
├──────────────────────────────────────────────┤
│              WebSocket (内置)                  │
│          wsserver 内嵌于主进程                    │
├─────────────────────┬────────────────────────┤
│    Orchestrator      │    Spec Engine          │
│    · Agent层级管理    │    · 接口文档            │
│    · 任务拆解/分配     │    · 变更广播            │
│    · 消息路由         │    · 契约校验            │
│    · 审核链           │                       │
├─────────────────────┴────────────────────────┤
│               Agent Runtime                   │
│    Agent基类 · Context管理 · Tool分发           │
├──────────────────────────────────────────────┤
│               Tool System                     │
│    file读写 · shell执行 · git操作 · 文本搜索     │
├──────────────────────────────────────────────┤
│            File System (唯一存储)               │
│    代码 · 任务 · 消息 · 文档 · 知识 · 配置         │
└──────────────────────────────────────────────┘

                    ▲ LLM 调用
                    │
┌───────────────────┴──────────────────────────┐
│              LLM Module (独立模块)              │
│  · 接收 Agent 请求                             │
│  · 只支持 OpenAI 兼容 API                       │
│  · 独立配置文件 (llm.json)                       │
│  · base_url + api_key + model                  │
└──────────────────────────────────────────────┘
```

---

## 三、数据存储（全文件）

```
项目目录/
├── .forge/
│   ├── config.json             # 项目配置（技术栈、Agent定义）
│   ├── llm.json                # LLM 独立配置（base_url, api_key, model）
│   ├── agents/
│   │   ├── chief.json          # 状态: {id, template, tasks[], children[]}
│   │   ├── lead-frontend.json
│   │   └── ...
│   ├── tasks/
│   │   ├── task_001.json       # {id, title, desc, assignee, status, review...}
│   │   └── ...
│   ├── messages/
│   │   ├── chief.jsonl         # 追加写入，一行一条消息
│   │   └── ...
│   ├── knowledge/
│   │   ├── decisions.md        # 决策记录（Markdown，人类可读+可搜索）
│   │   ├── conventions.md      # 代码规范
│   │   ├── context.md          # 项目上下文
│   │   └── lessons.md          # 经验教训
│   └── spec/
│       ├── api.md              # 接口文档
│       ├── data-model.md       # 数据模型
│       └── changelog.md        # 变更记录
├── src/                        # 实际项目代码
└── ...
```

### 存储策略

| 数据 | 格式 | 操作 |
|------|------|------|
| Agent状态 | JSON | 启动读全量，变更时全量覆写 |
| 任务 | JSON | 一个任务一个文件，按需读写 |
| 消息历史 | JSONL | 追加写入，读末尾N行 |
| 知识/文档 | Markdown | 人类可读，Agent用全文搜索或分段读取 |
| 配置 | JSON | 启动读一次 |

### 搜索方案（替代 LanceDB）

Agent 需要"搜索相关上下文"时：

1. **精确匹配** → 文件名、任务ID、Agent ID
2. **关键词搜索** → 在 `.forge/knowledge/` 和 `.forge/spec/` 的 Markdown 中全文检索
3. **语义搜索** → 可选，未来内置轻量级向量引擎（onnx-runtime + 小模型，全部本地）

P0 阶段只用前两种，语义搜索 P6 再考虑。

---

## 四、LLM Module（独立模块）

### 设计原则

LLM Module 是 Forge 内部一个**独立子模块**，与 Agent Runtime 并列但职责单一：

- **只做一件事**：接收请求 → 调用 LLM API → 返回结果
- **只支持一种协议**：OpenAI Chat Completions 兼容接口
- **独立配置**：用户通过 `llm.json` 配置，Agent 代码不感知具体提供商

### 配置文件 `.forge/llm.json`

```json
{
  "baseUrl": "https://api.deepseek.com",
  "apiKey": "sk-xxxxxxxxxxxxxxxx",
  "model": "deepseek-v4-pro",
  "defaults": {
    "temperature": 0.7,
    "maxTokens": 8192
  },
  "roles": {
    "chief": {
      "model": "deepseek-v4-pro",
      "temperature": 0.3
    },
    "lead": {
      "model": "deepseek-v4-flash",
      "temperature": 0.5
    },
    "dev": {
      "model": "deepseek-v4-flash",
      "temperature": 0.2
    }
  }
}
```

- `baseUrl`：兼容 OpenAI `/v1/chat/completions` 的端点
- `apiKey`：用户自己的 key
- `model`：默认模型
- `roles`：可选，不同角色用不同模型（省钱分离逻辑）

### 调用流程

```
Agent                          LLM Module                外部API
  │                                 │                       │
  ├─ callLLM({messages, tools}) ──►│                       │
  │                                 ├─ 读取 llm.json        │
  │                                 ├─ 组装请求体            │
  │                                 ├─ POST /v1/chat/... ──►│
  │                                 │◄────── 响应 ──────────┤
  │                                 ├─ 解析函数调用/文本      │
  │◄── {content, functionCalls} ───┤                       │
```

### 接口

```typescript
interface LLMRequest {
  agentRole: "chief" | "lead" | "dev" | "spec";
  messages: ChatMessage[];
  tools?: ToolDefinition[];     // 可用工具列表
  stream?: boolean;             // 是否流式（GUI用）
}

interface LLMResponse {
  content: string | null;
  toolCalls?: { name: string; arguments: Record<string, unknown> }[];
  usage: { inputTokens: number; outputTokens: number };
}

// Agent 调用
const response = await llm.call({
  agentRole: "chief",
  messages: [...context, userMessage],
  tools: agent.getTools()
});
```

---

## 五、Agent 层级

```
                     👤 PM (用户)
                      │
           ┌──────────┼──────────┐
           │          │          │
     直接对话面板   审核面板   全局通知
           │          │          │
      ┌────┴──────────┴──────────┴────┐
      │                               │
      ▼                               ▼
╔═══════════╗                 直接对话任意Agent
║  Chief    ║                 (点击树状图节点)
║  项目总负责 ║
╚════╤═════╤╝
     │     │
 ┌───┘     └───┐
 ▼             ▼
╔════════╗  ╔════════╗      ... 可扩展更多Lead
║ Lead   ║  ║ Lead   ║
║ 前端    ║  ║ 后端    ║
╚═══╤════╝  ╚═══╤════╝
 ┌──┴──┐      ┌──┴──┐
 ▼     ▼      ▼     ▼
┌───┐ ┌───┐ ┌───┐ ┌───┐
│UI │ │FE │ │API│ │DB │
│Dev│ │Dev│ │Dev│ │Dev│
└───┘ └───┘ └───┘ └───┘


┌──────────┐
│  Spec    │    独立角色，不属于层级
│  文档官   │    监听全局，维护接口文档
└──────────┘
```

### 预设角色模板

| 模板 | 级别 | 职责 | 工具权限 |
|------|------|------|----------|
| `chief` | 0 | 需求分析→拆解→分派→验收→汇总 | 全部 |
| `lead-*` | 1 | 领域拆解、子任务分派、子模块验收 | 文件+Shell+Git+子Agent |
| `dev-*` | 2 | 具体开发执行 | 文件+Shell(有限) |
| `spec` | 独立 | 文档维护 | 文件 |

Chief 根据项目需要从模板池中实例化角色，填入具体上下文。

---

## 六、消息协议

```typescript
interface Message {
  id: string;                   // uuid
  from: string;                 // "agent:chief" | "user" | "system"
  to: string;                   // agent id | "broadcast" | "user"
  type: "task_assign"
      | "task_submit"
      | "task_review"
      | "query"
      | "report"
      | "spec_update"
      | "broadcast"
      | "user_message"
      | "user_review";
  payload: Record<string, any>;
  parentTaskId?: string;
  projectId: string;
  timestamp: string;
  replyTo?: string;
}
```

---

## 七、工具系统

| 工具 | 功能 | 权限 |
|------|------|------|
| `file_read` | 读取文件 | 全部 |
| `file_write` | 写入文件 | 全部 |
| `file_list` | 列目录 | 全部 |
| `file_search` | 全文搜索（.forge 内 Markdown） | 全部 |
| `shell_exec` | 执行命令（限制项目目录内） | Lead+ |
| `git_status` | Git状态 | Lead+ |
| `git_commit` | 提交 | Lead+ |
| `task_create` | 创建子任务 | Chief, Lead |
| `task_query` | 查任务 | 全部 |
| `agent_spawn` | 创建下级Agent | Chief, Lead |
| `spec_read` | 查接口文档 | 全部 |
| `spec_write` | 写接口文档 | Spec |

---

## 八、审核流程

```
Dev 完成 Task → 提交 Lead
                 │
         ┌───────┴───────┐
         ▼               ▼
     通过             不通过 → 回退Dev → 重做 → 再提交
         │
         ▼
  Lead整合Module → 提交 Chief
                        │
                ┌───────┴───────┐
                ▼               ▼
            通过             不通过 → 回退Lead
                │
                ▼
        Chief提交 PM审核
                │
        ┌───────┴───────┐
        ▼               ▼
    通过✅          不通过❌ → 意见回传Chief
```

---

## 九、技术栈（最终）

| 组件 | 选型 | 理由 |
|------|------|------|
| **桌面壳** | Electron | 跨平台，打包即用 |
| **GUI** | React + TypeScript + Vite | 嵌入 Electron |
| **后端引擎** | Node.js（内嵌于 Electron 主进程） | 零外部进程 |
| **通信** | 内嵌 WebSocket (ws) | GUI ↔ 引擎 |
| **文件操作** | Node.js fs 模块 | 原生 |
| **LLM调用** | 内嵌 HTTP Client | 调DeepSeek/百炼 |
| **打包** | electron-builder | 输出 .exe / .dmg / .AppImage |

### 依赖清单（最终打包入内）

```json
{
  "dependencies": {
    "ws": "*",
    "react": "*",
    "react-dom": "*",
    "reactflow": "*",
    "monaco-editor": "*"
  },
  "devDependencies": {
    "electron": "*",
    "electron-builder": "*",
    "vite": "*",
    "typescript": "*"
  }
}
```

**用户拿到的是一个 .exe，双击打开，选个项目目录，开始协作。**

---

## 十、项目结构

```
forge/
├── packages/
│   ├── llm/                    # @forge/llm (独立LLM模块)
│   │   ├── src/
│   │   │   ├── index.ts        # LLM.call() 入口
│   │   │   ├── config.ts       # 读取 llm.json
│   │   │   ├── client.ts       # OpenAI兼容 HTTP 客户端
│   │   │   └── types.ts        # LLMRequest/LLMResponse
│   │   └── package.json
│   │
│   ├── core/                   # @forge/core
│   │   ├── src/
│   │   │   ├── agent/          # Agent 基类、模板
│   │   │   ├── orchestrator/   # 编排引擎
│   │   │   ├── protocol/       # 消息协议
│   │   │   ├── tool/           # 工具系统
│   │   │   ├── spec/           # 文档引擎
│   │   │   └── store/          # 文件读写
│   │   └── package.json
│   │
│   ├── gateway/                # @forge/gateway
│   │   ├── src/
│   │   │   ├── ws.ts           # WebSocket 服务
│   │   │   └── index.ts
│   │   └── package.json
│   │
│   └── gui/                    # @forge/gui (Electron + React)
│       ├── src/
│       │   ├── main/           # Electron 主进程
│       │   │   └── index.ts    # 创建窗口 + 启动引擎
│       │   ├── renderer/       # React
│       │   │   ├── App.tsx
│       │   │   ├── components/
│       │   │   │   ├── ProjectTree.tsx
│       │   │   │   ├── ChatPanel.tsx
│       │   │   │   ├── CodeViewer.tsx
│       │   │   │   ├── ReviewPanel.tsx
│       │   │   │   └── TaskBoard.tsx
│       │   │   ├── hooks/
│       │   │   └── store/
│       │   └── preload/
│       └── package.json
│
├── docs/
│   └── architecture.md
│
├── package.json               # pnpm workspace root
├── tsconfig.json
└── pnpm-workspace.yaml
```

---

## 十、开发路线图

| 阶段 | 内容 | 可验证 |
|------|------|--------|
| **P0** | Agent基类 + 消息协议 + LLM客户端 + 文件工具 | 单Agent对话 |
| **P1** | Orchestrator + 层级管理 + 任务管道 | 多层Agent协作 |
| **P2** | Spec Engine + 全文搜索 | 文档自动维护 |
| **P3** | WebSocket Gateway（内嵌） | 后端可连通 |
| **P4** | Electron壳 + React GUI | 可视化操作 |
| **P5** | 树状图 + 聊天面板 + 审核面板 | 完整交互 |
| **P6** | Monaco集成 + 打包 | 可分发 .exe |

---

## 十二、确认清单

| # | 问题 | 状态 |
|---|------|------|
| 1 | 语言 | ✅ TypeScript 全栈 |
| 2 | LLM 接入 | ✅ OpenAI 兼容 · 独立模块 · 独立配置 |
| 3 | 搜索方案 | ✅ P0-P2 全文搜索，P6 可升级向量 |
| 4 | 包管理 | ✅ pnpm workspace |

---

*只剩包管理确认，之后进入 P0 开发。*
