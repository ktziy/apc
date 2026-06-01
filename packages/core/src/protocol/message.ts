// ============================================================
// @apc/core — 消息协议
// 所有 Agent 间通信的统一 JSON 格式
// ============================================================

import { randomUUID } from "node:crypto";

// --------------- 消息类型 ---------------

export const MESSAGE_TYPES = [
  "task_assign",
  "task_submit",
  "task_review",
  "query",
  "report",
  "spec_update",
  "broadcast",
  "user_message",
  "user_review",
  "system_event",
] as const;

export type MessageType = (typeof MESSAGE_TYPES)[number];

// --------------- 消息实体 ---------------

export interface Message {
  /** 唯一 ID */
  id: string;
  /** 发送方: "user" | "system" | "agent:<id>" */
  from: string;
  /** 接收方: "user" | "broadcast" | "agent:<id>" */
  to: string;
  /** 消息类型 */
  type: MessageType;
  /** 自定义负载 */
  payload: Record<string, unknown>;
  /** 所属父任务 ID */
  parentTaskId?: string;
  /** 项目 ID */
  projectId: string;
  /** 创建时间 (ISO 8601) */
  timestamp: string;
  /** 回复的消息 ID */
  replyTo?: string;
}

// --------------- Payload 类型别名（文档用） ---------------

export interface TaskAssignPayload {
  taskId: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
}

export interface TaskSubmitPayload {
  taskId: string;
  summary: string;
  artifacts: Artifact[];
}

export interface TaskReviewPayload {
  taskId: string;
  verdict: "pass" | "reject";
  comments: string;
}

export interface SpecUpdatePayload {
  specId: string;
  category: string;
  title: string;
  changes: string;
}

export interface Artifact {
  type: "file" | "code_block" | "doc_section";
  path?: string;
  content: string;
  language?: string;
}

// --------------- 工厂函数 ---------------

/**
 * 创建一条消息，自动填充 id 和 timestamp
 */
export function createMessage(params: {
  from: string;
  to: string;
  type: MessageType;
  payload: Record<string, unknown>;
  projectId: string;
  parentTaskId?: string;
  replyTo?: string;
}): Message {
  return {
    id: `msg_${randomUUID().slice(0, 8)}`,
    from: params.from,
    to: params.to,
    type: params.type,
    payload: params.payload,
    projectId: params.projectId,
    parentTaskId: params.parentTaskId,
    replyTo: params.replyTo,
    timestamp: new Date().toISOString(),
  };
}

// --------------- 便捷工厂 ---------------

export function taskAssign(
  from: string,
  to: string,
  projectId: string,
  taskId: string,
  title: string,
  description: string,
  parentTaskId?: string,
): Message {
  return createMessage({
    from,
    to,
    type: "task_assign",
    projectId,
    parentTaskId,
    payload: { taskId, title, description },
  });
}

export function taskSubmit(
  from: string,
  to: string,
  projectId: string,
  taskId: string,
  summary: string,
  artifacts: Artifact[],
  parentTaskId?: string,
): Message {
  return createMessage({
    from,
    to,
    type: "task_submit",
    projectId,
    parentTaskId,
    payload: { taskId, summary, artifacts },
  });
}

export function taskReview(
  from: string,
  to: string,
  projectId: string,
  taskId: string,
  verdict: "pass" | "reject",
  comments: string,
  parentTaskId?: string,
): Message {
  return createMessage({
    from,
    to,
    type: "task_review",
    projectId,
    parentTaskId,
    payload: { taskId, verdict, comments },
  });
}

export function userMessage(
  from: string,
  to: string,
  projectId: string,
  content: string,
  replyTo?: string,
): Message {
  return createMessage({
    from,
    to,
    type: "user_message",
    projectId,
    payload: { content },
    replyTo,
  });
}

export function specUpdate(
  projectId: string,
  specId: string,
  category: string,
  title: string,
  changes: string,
): Message {
  return createMessage({
    from: "agent:spec",
    to: "broadcast",
    type: "spec_update",
    projectId,
    payload: { specId, category, title, changes },
  });
}

// --------------- 校验 ---------------

export function isValidMessage(msg: unknown): msg is Message {
  if (!msg || typeof msg !== "object") return false;
  const m = msg as Record<string, unknown>;
  return (
    typeof m.id === "string" &&
    typeof m.from === "string" &&
    typeof m.to === "string" &&
    typeof m.type === "string" &&
    MESSAGE_TYPES.includes(m.type as MessageType) &&
    typeof m.payload === "object" &&
    typeof m.projectId === "string" &&
    typeof m.timestamp === "string"
  );
}
