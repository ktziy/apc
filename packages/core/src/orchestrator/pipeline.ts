// ============================================================
// @apc/core — 任务管道
// 任务的完整生命周期管理
// ============================================================

import { randomUUID } from "node:crypto";
import {
  saveTask,
  loadTask,
  type TaskRecord,
} from "../store/file-store.js";
import type { Message } from "../protocol/message.js";
import { taskAssign, taskSubmit, taskReview } from "../protocol/message.js";
import type { Agent } from "../agent/base.js";
import type { AgentManager } from "./manager.js";
import type { MessageRouter } from "./router.js";

// --------------- 类型 ---------------

export interface TaskInfo {
  id: string;
  title: string;
  status: string;
  assignee: string;
  assigner: string;
  parentTaskId?: string;
  projectId: string;
  createdAt: string;
  updatedAt: string;
}

export type TaskStatus =
  | "pending"
  | "in_progress"
  | "submitted"
  | "passed"
  | "rejected";

// --------------- TaskPipeline ---------------

export class TaskPipeline {
  private manager: AgentManager;

  constructor(manager: AgentManager) {
    this.manager = manager;
  }

  /**
   * 创建新任务
   */
  createTask(params: {
    title: string;
    description: string;
    assignee: string;       // Agent ID
    assigner: string;       // 上级 Agent ID
    parentTaskId?: string;
    projectId: string;
  }): TaskRecord {
    const task: TaskRecord = {
      id: `task_${randomUUID().slice(0, 8)}`,
      title: params.title,
      description: params.description,
      assignee: params.assignee,
      assigner: params.assigner,
      parentTaskId: params.parentTaskId,
      projectId: params.projectId,
      status: "pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 获取项目的 .apc 目录
    const projectDir = `${process.cwd()}/.apc`;
    saveTask(projectDir, task);

    // 更新 assignee 的 tasks 列表
    const agent = this.manager.get(params.assignee);
    if (agent) {
      agent.status = "idle";
      agent.save();
    }

    return task;
  }

  /**
   * 分配任务（发送 task_assign 消息给目标 Agent）
   */
  assign(assigner: Agent, task: TaskRecord): Message {
    const assignee = this.manager.get(task.assignee);
    if (!assignee) throw new Error(`目标任务对象不存在: ${task.assignee}`);

    task.status = "in_progress";
    task.updatedAt = new Date().toISOString();
    // save task

    return taskAssign(
      `agent:${assigner.id}`,
      `agent:${assignee.id}`,
      task.projectId,
      task.id,
      task.title,
      task.description,
      task.parentTaskId,
    );
  }

  /**
   * 提交任务成果
   */
  submit(
    assignee: Agent,
    task: TaskRecord,
    summary: string,
    artifacts: Array<{
      type: "file" | "code_block" | "doc_section";
      path?: string;
      content: string;
      language?: string;
    }>,
  ): Message {
    task.status = "submitted";
    task.artifacts = artifacts;
    task.updatedAt = new Date().toISOString();

    const parent = this.manager.getParent(assignee.id);
    const to = parent ? `agent:${parent.id}` : "user";

    return taskSubmit(
      `agent:${assignee.id}`,
      to,
      task.projectId,
      task.id,
      summary,
      artifacts,
      task.parentTaskId,
    );
  }

  /**
   * 审核任务
   */
  review(
    reviewer: Agent,
    task: TaskRecord,
    verdict: "pass" | "reject",
    comments: string,
  ): Message {
    task.status = verdict === "pass" ? "passed" : "rejected";
    task.reviewComments = comments;
    task.updatedAt = new Date().toISOString();

    return taskReview(
      `agent:${reviewer.id}`,
      `agent:${task.assignee}`,
      task.projectId,
      task.id,
      verdict,
      comments,
      task.parentTaskId,
    );
  }

  /**
   * 获取某 Agent 的所有任务
   */
  getAgentTasks(agentId: string): TaskRecord[] {
    // 从文件系统加载 (简化版)
    return [];
  }

  /**
   * 获取任务的子任务
   */
  getSubTasks(taskId: string): TaskRecord[] {
    // 从文件系统查找 parentTaskId 匹配的
    return [];
  }

  /**
   * 创建子任务
   */
  createSubTask(
    parentTask: TaskRecord,
    title: string,
    description: string,
    assignee: string,
  ): TaskRecord {
    return this.createTask({
      title,
      description,
      assignee,
      assigner: parentTask.assigner,
      parentTaskId: parentTask.id,
      projectId: parentTask.projectId,
    });
  }
}
