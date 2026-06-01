// ============================================================
// @apc/core — Spec Engine
// 项目接口文档管理：API 文档 / 数据模型 / 契约 / 变更记录
// ============================================================

import {
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { join, dirname } from "node:path";
import type { Message } from "../protocol/message.js";
import { createMessage } from "../protocol/message.js";

// --------------- 类型 ---------------

export type SpecCategory =
  | "api"
  | "data_model"
  | "contract"
  | "config"
  | "naming"
  | "changelog";

export interface SpecEntry {
  path: string;          // 相对于 spec 目录
  category: SpecCategory;
  title: string;
  content: string;        // Markdown
  version: number;
  updatedAt: string;
}

export interface SpecIndex {
  entries: Array<{
    path: string;
    title: string;
    category: SpecCategory;
    updatedAt: string;
  }>;
}

// --------------- SpecEngine ---------------

export class SpecEngine {
  private specDir: string;
  private projectId: string;

  constructor(projectDir: string, projectId: string) {
    this.specDir = join(projectDir, ".apc", "spec");
    this.projectId = projectId;
    this.ensureDir();
  }

  // --------------- 读取 ---------------

  /**
   * 获取索引（所有文档列表）
   */
  getIndex(): SpecIndex {
    this.ensureDir();
    const entries: SpecIndex["entries"] = [];

    try {
      this.scanDir(this.specDir, "", entries);
    } catch {
      // empty
    }

    return { entries };
  }

  /**
   * 读取一篇文档
   */
  read(path: string): SpecEntry | null {
    const fullPath = join(this.specDir, path);
    if (!existsSync(fullPath)) return null;

    const content = readFileSync(fullPath, "utf-8");
    const category = this.inferCategory(path);
    const title = this.extractTitle(content) || path.replace(/\.md$/, "");

    return {
      path,
      category,
      title,
      content,
      version: 1,
      updatedAt: "",
    };
  }

  /**
   * 按分类列出文档
   */
  listByCategory(category: SpecCategory): SpecEntry[] {
    const index = this.getIndex();
    const results: SpecEntry[] = [];
    for (const entry of index.entries) {
      if (entry.category === category) {
        const doc = this.read(entry.path);
        if (doc) results.push(doc);
      }
    }
    return results;
  }

  // --------------- 写入 ---------------

  /**
   * 创建或更新文档
   */
  write(
    path: string,
    content: string,
  ): { entry: SpecEntry; changed: boolean } {
    const fullPath = join(this.specDir, path);
    const existed = existsSync(fullPath);
    const oldContent = existed ? readFileSync(fullPath, "utf-8") : "";

    mkdirSync(dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, content, "utf-8");

    const category = this.inferCategory(path);
    const title = this.extractTitle(content) || path.replace(/\.md$/, "");

    const entry: SpecEntry = {
      path,
      category,
      title,
      content,
      version: 1,
      updatedAt: new Date().toISOString(),
    };

    return { entry, changed: oldContent !== content };
  }

  /**
   * 追加变更记录
   */
  appendChangelog(change: string): void {
    const date = new Date().toISOString().slice(0, 10);
    const path = "changelog.md";
    const fullPath = join(this.specDir, path);

    const line = `- ${date}: ${change}\n`;
    const existing = existsSync(fullPath)
      ? readFileSync(fullPath, "utf-8")
      : "# 变更记录\n\n";

    writeFileSync(fullPath, existing + line, "utf-8");
  }

  // --------------- 变更广播 ---------------

  /**
   * 创建 spec_update 广播消息
   */
  broadcast(
    path: string,
    category: SpecCategory,
    title: string,
    changes: string,
  ): Message {
    return createMessage({
      from: "agent:spec",
      to: "broadcast",
      type: "spec_update",
      payload: {
        specPath: path,
        category,
        title,
        changes,
      },
      projectId: this.projectId,
    });
  }

  // --------------- 辅助 ---------------

  private ensureDir(): void {
    if (!existsSync(this.specDir)) {
      mkdirSync(this.specDir, { recursive: true });
    }
  }

  private scanDir(
    dir: string,
    prefix: string,
    out: SpecIndex["entries"],
  ): void {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const e of entries) {
      const relPath = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isDirectory()) {
        this.scanDir(join(dir, e.name), relPath, out);
      } else if (e.name.endsWith(".md")) {
        const fullPath = join(dir, e.name);
        const content = readFileSync(fullPath, "utf-8");
        out.push({
          path: relPath,
          title: this.extractTitle(content) || e.name,
          category: this.inferCategory(relPath),
          updatedAt: "",
        });
      }
    }
  }

  private inferCategory(path: string): SpecCategory {
    if (path.includes("api")) return "api";
    if (path.includes("data-model") || path.includes("schema")) return "data_model";
    if (path.includes("contract")) return "contract";
    if (path.includes("config") || path.includes("llm")) return "config";
    if (path.includes("naming") || path.includes("convention")) return "naming";
    if (path.includes("changelog")) return "changelog";
    return "api"; // default
  }

  private extractTitle(markdown: string): string | null {
    const match = markdown.match(/^#\s+(.+)/m);
    return match ? match[1]!.trim() : null;
  }
}
