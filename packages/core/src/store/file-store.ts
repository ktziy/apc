// ============================================================
// @apc/core — 文件存储
// 所有数据以文件形式持久化，零数据库依赖
// ============================================================

import {
  readFileSync,
  writeFileSync,
  appendFileSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { join, dirname } from "node:path";
import type { Message } from "../protocol/message.js";

// --------------- Agent 状态 ---------------

export interface AgentState {
  id: string;
  template: string;
  parent: string | null;
  children: string[];
  tasks: string[];
  status: "idle" | "working" | "waiting_review";
  lastActive: string;
}

export function saveAgentState(
  dotDir: string,
  state: AgentState,
): void {
  const path = join(dotDir, "agents", `${state.id}.json`);
  ensureDir(path);
  writeFileSync(path, JSON.stringify(state, null, 2), "utf-8");
}

export function loadAgentState(
  dotDir: string,
  agentId: string,
): AgentState | null {
  const path = join(dotDir, "agents", `${agentId}.json`);
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as AgentState;
  } catch {
    return null;
  }
}

export function listAgentStates(dotDir: string): AgentState[] {
  // 简单实现：目前需要外部传入文件列表
  // 完整版在工具系统 file_list 中实现
  return [];
}

// --------------- 消息历史 (JSONL) ---------------

/**
 * 追加一条消息到 agent 的消息文件（JSONL 格式）
 */
export function appendMessage(
  dotDir: string,
  agentId: string,
  message: Message,
): void {
  const path = join(dotDir, "messages", `${agentId}.jsonl`);
  ensureDir(path);
  appendFileSync(path, JSON.stringify(message) + "\n", "utf-8");
}

/**
 * 读取 agent 最近的 N 条消息
 */
export function loadRecentMessages(
  dotDir: string,
  agentId: string,
  limit: number = 50,
): Message[] {
  const path = join(dotDir, "messages", `${agentId}.jsonl`);
  if (!existsSync(path)) return [];

  const lines = readFileSync(path, "utf-8")
    .trim()
    .split("\n")
    .filter(Boolean);

  const recent = lines.slice(-limit);
  const messages: Message[] = [];
  for (const line of recent) {
    try {
      messages.push(JSON.parse(line));
    } catch {
      // 跳过损坏的行
    }
  }
  return messages;
}

// --------------- 任务记录 ---------------

export interface TaskRecord {
  id: string;
  title: string;
  description: string;
  assignee: string;
  assigner: string;
  parentTaskId?: string;
  projectId: string;
  status: "pending" | "in_progress" | "submitted" | "passed" | "rejected";
  reviewComments?: string;
  artifacts?: Array<{
    type: string;
    path?: string;
    content: string;
    language?: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export function saveTask(
  dotDir: string,
  task: TaskRecord,
): void {
  const path = join(dotDir, "tasks", `${task.id}.json`);
  ensureDir(path);
  writeFileSync(path, JSON.stringify(task, null, 2), "utf-8");
}

export function loadTask(
  dotDir: string,
  taskId: string,
): TaskRecord | null {
  const path = join(dotDir, "tasks", `${taskId}.json`);
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as TaskRecord;
  } catch {
    return null;
  }
}

// --------------- 工具函数 ---------------

function ensureDir(filePath: string): void {
  const dir = dirname(filePath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}
