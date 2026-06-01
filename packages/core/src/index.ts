// ============================================================
// @apc/core — 入口
// ============================================================

// 消息协议
export {
  createMessage,
  taskAssign,
  taskSubmit,
  taskReview,
  userMessage,
  specUpdate,
  isValidMessage,
} from "./protocol/message.js";
export type {
  Message,
  MessageType,
  TaskAssignPayload,
  TaskSubmitPayload,
  TaskReviewPayload,
  SpecUpdatePayload,
  Artifact,
} from "./protocol/message.js";

// Agent
export { Agent } from "./agent/base.js";
export type { AgentConfig, AgentStatus } from "./agent/base.js";

// 角色模板
export { templates, getTemplate, listTemplateIds } from "./agent/templates.js";
export type { AgentTemplate } from "./agent/templates.js";

// 工具系统
export { ToolRegistry } from "./tool/registry.js";
export type { Tool, ToolResult } from "./tool/registry.js";

// 内置工具
export { builtinTools, setProjectRoot, createManagerTools } from "./tool/builtin.js";

// 编排引擎
export {
  AgentManager,
  MessageRouter,
  TaskPipeline,
} from "./orchestrator/index.js";
export type {
  AgentInfo,
  TreeInfo,
  RouteResult,
  TaskInfo,
  TaskStatus,
} from "./orchestrator/index.js";

// Spec 引擎
export { SpecEngine, Searcher } from "./spec/index.js";
export type {
  SpecEntry,
  SpecCategory,
  SpecIndex,
  SearchHit,
  SearchResult,
  SearchOptions,
} from "./spec/index.js";

// 文件存储
export {
  saveAgentState,
  loadAgentState,
  listAgentStates,
  appendMessage,
  loadRecentMessages,
  saveTask,
  loadTask,
} from "./store/file-store.js";
export type { AgentState, TaskRecord } from "./store/file-store.js";
