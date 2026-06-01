# 开发进度

> APC | 最后更新: 2026-05-31 19:00

## 整体状态

全部模块已完成，待修复 1 个 GUI 交互 Bug。

| 阶段 | 模块 | 状态 |
|------|------|------|
| P0 | @apc/llm | ✅ |
| P0 | @apc/core | ✅ (协议+Agent+工具+编排) |
| P2 | Spec Engine | ✅ |
| P3 | @apc/gateway | ✅ |
| P4-P6 | GUI + 打包 | ✅ 框架完成 |

## 已完成功能

- OpenAI 兼容 LLM 通信 (流式+tool_calls)
- 10 种消息协议
- Agent 基类 + tool-calling 循环 (30 轮上限)
- 7 个内置工具 (file_read/write/list/search/shell_exec/git_status/git_commit)
- 11 种角色模板 (chief/lead×3/dev×5/info/spec)
- Agent 生命周期管理 + 树状结构 + 消息路由
- 接口文档引擎 + 全文搜索
- WebSocket Gateway (实时双向)
- Electron + React GUI (树状图/多会话聊天/审核面板/代码查看)
- WelcomeScreen 启动引导
- Chief "不写代码只拆分" 模式
- Info Agent 信息总线
- AI 记忆目录 (.apc/memory/<id>/)

## 已知 Bug

1. **GUI 回复不显示**：Chief 回复路由到 chief-01 线程，用户看全局线程看不到。需改 App.tsx 的 reply 路由逻辑。

## 已修复的 Bug（备忘）

- route() 顺序：from==="user" 要在 to==="user" 之前
- ESM __dirname → import.meta.url
- file_read 对目录的 EISDIR 保护
- pnpm 各包需要自己的 typescript/@types/node
- Electron install.js 需要手动下载+解压 (GitHub 被墙)
