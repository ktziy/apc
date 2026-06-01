# APC — AI Project Conductor

> 多智能体协作开发系统 · PM 当用户 · AI 当员工 · 树状层级管理

---

## 概念

```
👤 PM (你)
 │
 ├─ 直接对话任意 AI
 ├─ 每个模块完成时审核
 │
 ▼
╔═══════════╗
║  Chief     ║  项目总负责：拆需求、分任务、验收
╚════╤═════╤╝
     │     │
  ┌──┘     └──┐
  ▼           ▼
 Lead          Lead        领域主管
  │            │
  ├──Dev       ├──Dev        执行者
  └──Dev       └──Dev
```

---

## 开发进度

| 阶段 | 状态 | 说明 |
|------|------|------|
| P0 — LLM 通信 | ✅ | OpenAI 兼容，流式，tool_calls |
| P0 — Agent 引擎 | ✅ | 协议 + 工具 + 编排 + 搜索 |
| P2 — Spec 文档 | ✅ | 接口文档 + 全文搜索 |
| P3 — Gateway | ✅ | WebSocket 实时通道 |
| P4 — GUI | ✅ | React + Electron，聊天+树状图 |
| P5 — GUI 完善 | ✅ | 审核面板 + 代码查看 + 标签页 |
| P6 — 打包 | ✅ | electron-builder 配置 |

---

## 在你的电脑上运行

### 1. 准备环境

需要安装：
- **Node.js** ≥ 18 (https://nodejs.org)
- **pnpm**：`npm install -g pnpm`
- **Git**

### 2. 克隆项目

把 `apc/` 文件夹复制到你电脑上。

### 3. 安装依赖

```bash
cd apc
pnpm install
```

首次安装会下载 Electron 二进制（~180MB），需要能访问 GitHub。

### 4. 配置 LLM

编辑 `.apc/llm.json`，填入你的 API：

```json
{
  "baseUrl": "https://api.deepseek.com",
  "apiKey": "sk-你的key",
  "model": "deepseek-v4-flash",
  "roles": {
    "chief": { "model": "deepseek-v4-pro", "temperature": 0.3 },
    "lead":  { "model": "deepseek-v4-flash", "temperature": 0.5 },
    "dev":   { "model": "deepseek-v4-flash", "temperature": 0.2 }
  }
}
```

支持所有 OpenAI 兼容接口（DeepSeek / 通义千问 / OpenAI / Ollama）。

### 5. 启动

```bash
# 终端 1：启动 Gateway（LLM 引擎 + WebSocket）
pnpm dev:gateway

# 终端 2：启动 GUI（或直接跑 Electron）
pnpm electron
```

GUI 启动后，点击"发送"输入需求，Chief Agent 会自动拆解任务、创建团队、分派开发。

### 6. 打包 .exe

```bash
pnpm package
```

产物在 `packages/gui/release/APC-x.x.x-Setup.exe`。

---

## 项目结构

```
apc/
├── .apc/
│   └── llm.json              # LLM 配置
├── packages/
│   ├── llm/     src/         # 通信模块 (4 文件)
│   ├── core/    src/         # Agent 引擎 (12 文件)
│   │   ├── protocol/         # 消息协议
│   │   ├── agent/            # Agent 基类 + 角色模板
│   │   ├── tool/             # 工具系统
│   │   ├── orchestrator/     # 编排引擎
│   │   ├── spec/             # 文档引擎
│   │   └── store/            # 文件存储
│   ├── gateway/ src/         # WebSocket (2 文件)
│   └── gui/     src/         # Electron + React (8 文件)
│       ├── main/             # Electron 主进程
│       ├── preload/          # 桥接
│       └── renderer/         # React 界面
├── docs/                     # 文档
├── package.json
└── pnpm-workspace.yaml
```

---

## 技术栈

TypeScript · pnpm workspace · Electron · React · Vite · WebSocket · 纯文件存储

---

*v0.2.0 · 2026-05-31*
