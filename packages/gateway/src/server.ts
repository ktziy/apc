// ============================================================
// @apc/gateway — WebSocket Server
// GUI ↔ 引擎实时通信
// ============================================================

import { WebSocketServer, WebSocket } from "ws";
import type { IncomingMessage } from "node:http";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { LLMInstance } from "@apc/llm";
import { createLLM } from "@apc/llm";
import type { Message } from "@apc/core";
import {
  AgentManager,
  MessageRouter,
  TaskPipeline,
  createMessage,
  createManagerTools,
} from "@apc/core";

// --------------- 类型 ---------------

export interface GatewayConfig {
  port?: number;
  host?: string;
}

export interface ClientInfo {
  id: string;
  ws: WebSocket;
  connectedAt: string;
}

export interface ClientRequest {
  type:
    | "chat"
    | "project_init"
    | "project_open"
    | "spawn"
    | "tree"
    | "task_create"
    | "ping";
  payload: Record<string, unknown>;
  requestId?: string;
}

export interface ServerEvent {
  type:
    | "reply"
    | "tree_update"
    | "task_update"
    | "agent_update"
    | "project_ready"
    | "error"
    | "pong"
    | "connected";
  payload: Record<string, unknown>;
  requestId?: string;
}

// --------------- GatewayServer ---------------

export class GatewayServer {
  private wss!: WebSocketServer;
  private clients = new Map<string, ClientInfo>();
  private manager: AgentManager | null = null;
  private router: MessageRouter | null = null;
  private pipeline: TaskPipeline | null = null;
  private projectId = "";
  private projectDir = "";
  private llm: LLMInstance | null = null;

  start(config: GatewayConfig = {}): void {
    const port = config.port ?? 3080;
    const host = config.host ?? "127.0.0.1";

    const http = createServer();
    this.wss = new WebSocketServer({ server: http, path: "/ws" });
    this.wss.on("connection", (ws, req) => this.handleConnection(ws, req));

    http.listen(port, host, () => {
      console.log(`[gateway] ws://${host}:${port}/ws`);
    });
  }

  stop(): void {
    this.wss?.close();
  }

  // --------------- 连接 ---------------

  private handleConnection(ws: WebSocket, _req: IncomingMessage): void {
    const clientId = randomUUID().slice(0, 8);
    this.clients.set(clientId, { id: clientId, ws, connectedAt: new Date().toISOString() });
    console.log(`[gateway] client connected: ${clientId}`);

    this.send(ws, { type: "connected", payload: { clientId } });

    ws.on("message", (raw) => this.handleMessage(ws, clientId, raw.toString()));
    ws.on("close", () => { this.clients.delete(clientId); });
  }

  private async handleMessage(ws: WebSocket, _cid: string, raw: string): Promise<void> {
    let req: ClientRequest;
    try { req = JSON.parse(raw); } catch {
      this.send(ws, { type: "error", payload: { message: "无效 JSON" } });
      return;
    }

    try {
      switch (req.type) {
        case "ping": this.send(ws, { type: "pong", payload: {} }); return;
        case "project_init": await this.handleProjectInit(ws, req); return;
        case "project_open": await this.handleProjectOpen(ws, req); return;
        case "chat": await this.handleChat(ws, req); return;
        case "spawn": await this.handleSpawn(ws, req); return;
        case "tree": await this.handleTree(ws, req); return;
        default:
          this.send(ws, { type: "error", payload: { message: `未知类型: ${req.type}` }, requestId: req.requestId });
      }
    } catch (err) {
      this.send(ws, { type: "error", payload: { message: err instanceof Error ? err.message : String(err) }, requestId: req.requestId });
    }
  }

  // --------------- 项目初始化 ---------------

  private async handleProjectInit(ws: WebSocket, req: ClientRequest): Promise<void> {
    const folderPath = req.payload.path as string;
    console.log("[gateway] project_init:", folderPath);
    if (!folderPath) {
      this.send(ws, { type: "error", payload: { message: "缺少项目路径" }, requestId: req.requestId });
      return;
    }

    this.projectDir = folderPath;

    // 确保 .apc/ 目录和默认配置
    const apcDir = join(folderPath, ".apc");
    if (!existsSync(apcDir)) {
      mkdirSync(apcDir, { recursive: true });
      mkdirSync(join(apcDir, "agents"), { recursive: true });
      mkdirSync(join(apcDir, "tasks"), { recursive: true });
      mkdirSync(join(apcDir, "messages"), { recursive: true });
      mkdirSync(join(apcDir, "spec"), { recursive: true });
      mkdirSync(join(apcDir, "knowledge"), { recursive: true });
      mkdirSync(join(apcDir, "memory"), { recursive: true });
    }

    // 如果项目目录下没有 llm.json，从 apc 自己复制一份模板
    const llmPath = join(folderPath, "llm.json");
    if (!existsSync(llmPath)) {
      const apcLlmPath = join(process.cwd(), "llm.json");
      if (existsSync(apcLlmPath)) {
        writeFileSync(llmPath, readFileSync(apcLlmPath, "utf-8"));
      }
    }

    await this.initEngine(folderPath);

    this.send(ws, {
      type: "project_ready",
      payload: { path: folderPath, message: `项目已创建: ${folderPath}` },
      requestId: req.requestId,
    });

    this.broadcastTree();
  }

  private async handleProjectOpen(ws: WebSocket, req: ClientRequest): Promise<void> {
    const folderPath = req.payload.path as string;
    if (!folderPath) {
      this.send(ws, { type: "error", payload: { message: "缺少项目路径" }, requestId: req.requestId });
      return;
    }

    const apcDir = join(folderPath, ".apc");
    if (!existsSync(apcDir)) {
      this.send(ws, { type: "error", payload: { message: "该文件夹不是 APC 项目（无 .apc/ 目录）" }, requestId: req.requestId });
      return;
    }

    await this.initEngine(folderPath);

    this.send(ws, {
      type: "project_ready",
      payload: { path: folderPath, message: `项目已打开: ${folderPath}` },
      requestId: req.requestId,
    });

    this.broadcastTree();
  }

  private async initEngine(folderPath: string): Promise<void> {
    this.projectDir = folderPath;
    this.projectId = "apc-" + randomUUID().slice(0, 6);
    // LLM 配置统一从 apc 所在目录读取
    this.llm = createLLM(process.cwd());
    this.manager = new AgentManager(this.projectId, folderPath, this.llm);
    this.router = new MessageRouter(this.manager);
    this.pipeline = new TaskPipeline(this.manager);

    // 注册 Agent 管理工具（依赖 manager + router + 实时推送回调）
    const mgrTools = createManagerTools(this.manager, this.router, (from, content) => {
      // 子 Agent 回复实时推送到所有连接的客户端
      for (const [, c] of this.clients) {
        if (c.ws.readyState === WebSocket.OPEN) {
          this.send(c.ws, { type: "reply", payload: { content, from } });
        }
      }
    });
    this.manager.registerTools(mgrTools);

    this.manager.initProject();
  }

  // --------------- 对话 ---------------

  private async handleChat(ws: WebSocket, req: ClientRequest): Promise<void> {
    console.log("[gateway] chat request, manager:", !!this.manager, "content:", String(req.payload.content).slice(0, 50));
    try {
      await this.doChat(ws, req);
    } catch (err) {
      console.error("[gateway] handleChat crash:", err);
      this.send(ws, { type: "error", payload: { message: `内部错误: ${err instanceof Error ? err.message : String(err)}` }, requestId: req.requestId });
    }
  }

  private async doChat(ws: WebSocket, req: ClientRequest): Promise<void> {
    if (!this.manager || !this.router) {
      this.send(ws, { type: "error", payload: { message: "请先创建或打开项目" }, requestId: req.requestId });
      return;
    }

    const content = req.payload.content as string;
    if (!content) {
      this.send(ws, { type: "error", payload: { message: "消息不能为空" }, requestId: req.requestId });
      return;
    }

    const targetAgent = req.payload.target as string | undefined;
    const msg = createMessage({
      from: "user",
      to: targetAgent ? `agent:${targetAgent}` : "user",
      type: "user_message",
      payload: { content },
      projectId: this.projectId,
    });

    const result = await this.router.route(msg);
    console.log("[gateway] route result:", {
      hasReply: !!result.reply,
      replyFrom: result.reply?.from,
      replyLen: typeof result.reply?.payload.content === "string" ? (result.reply.payload.content as string).length : 0,
      error: result.error,
      sideEffects: result.sideEffects?.length ?? 0,
      agentCount: this.manager?.count() ?? 0,
    });

    if (result.error) {
      this.send(ws, { type: "error", payload: { message: result.error }, requestId: req.requestId });
      return;
    }

    // 1. 先发送所有子 Agent 在执行过程中的回复（agent_send 收集的）
    if (this.manager) {
      const childReplies = this.manager.flushReplies();
      for (const cr of childReplies) {
        this.send(ws, {
          type: "reply",
          payload: { content: cr.content, from: cr.from },
        });
      }
      console.log("[gateway] flushed", childReplies.length, "child replies");
    }

    // 2. 发送 Chief 的最终回复
    if (result.reply) {
      this.send(ws, {
        type: "reply",
        payload: { content: result.reply.payload.content, from: result.reply.from, type: result.reply.type },
        requestId: req.requestId,
      });
    }

    if (result.sideEffects) {
      for (const se of result.sideEffects) {
        this.send(ws, { type: "agent_update", payload: { from: se.from, type: se.type } });
      }
    }

    this.broadcastTree();
  }

  // --------------- Agent 操作 ---------------

  private async handleSpawn(ws: WebSocket, req: ClientRequest): Promise<void> {
    if (!this.manager) {
      this.send(ws, { type: "error", payload: { message: "项目未初始化" }, requestId: req.requestId });
      return;
    }
    const templateId = req.payload.template as string;
    const parentId = req.payload.parent as string;
    try {
      const agent = parentId
        ? this.manager.createChild(templateId, parentId)
        : this.manager.spawn(templateId, null);
      this.send(ws, { type: "reply", payload: { content: `已创建 ${agent.id}`, agent: { id: agent.id, template: agent.template } }, requestId: req.requestId });
      this.broadcastTree();
    } catch (err) {
      this.send(ws, { type: "error", payload: { message: err instanceof Error ? err.message : String(err) }, requestId: req.requestId });
    }
  }

  private async handleTree(ws: WebSocket, req: ClientRequest): Promise<void> {
    if (!this.manager) {
      this.send(ws, { type: "reply", payload: { tree: { agents: [], root: "" } }, requestId: req.requestId });
      return;
    }
    this.send(ws, { type: "reply", payload: { tree: this.manager.getTree() }, requestId: req.requestId });
  }

  // --------------- 广播 ---------------

  private broadcastTree(): void {
    if (!this.manager) return;
    const tree = this.manager.getTree();
    for (const [, c] of this.clients) {
      if (c.ws.readyState === WebSocket.OPEN) {
        this.send(c.ws, { type: "tree_update", payload: { tree } });
      }
    }
  }

  private send(ws: WebSocket, event: ServerEvent): void {
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(event));
  }
}
