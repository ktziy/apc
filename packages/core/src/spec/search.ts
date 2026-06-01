// ============================================================
// @apc/core — 全文搜索
// 在 .apc 目录内搜索 Markdown 和 JSON 文件
// ============================================================

import {
  readFileSync,
  readdirSync,
  existsSync,
  statSync,
} from "node:fs";
import { join, relative } from "node:path";

// --------------- 类型 ---------------

export interface SearchHit {
  file: string;           // 相对路径
  line: number;           // 行号 (1-based)
  content: string;        // 该行内容（截断到 200 字符）
  score: number;          // 0-1 相关性分数
}

export interface SearchResult {
  keyword: string;
  hits: SearchHit[];
  totalFiles: number;
  tookMs: number;
}

export interface SearchOptions {
  /** 限制返回条数（默认 50） */
  limit?: number;
  /** 搜索目录（默认 .apc） */
  searchDir?: string;
  /** 文件扩展名过滤（默认 [".md", ".json", ".jsonl"]） */
  extensions?: string[];
  /** 忽略大小写（默认 true） */
  caseSensitive?: boolean;
}

// --------------- Searcher ---------------

export class Searcher {
  private baseDir: string;

  /** @param projectDir 项目根目录 */
  constructor(projectDir: string) {
    this.baseDir = projectDir;
  }

  /**
   * 搜索关键词
   */
  search(keyword: string, options: SearchOptions = {}): SearchResult {
    const startMs = Date.now();

    const searchDir = options.searchDir ?? join(this.baseDir, ".apc");
    const extensions = options.extensions ?? [".md", ".json", ".jsonl"];
    const limit = options.limit ?? 50;
    const caseSensitive = options.caseSensitive ?? false;

    const k = caseSensitive ? keyword : keyword.toLowerCase();
    const hits: SearchHit[] = [];
    let totalFiles = 0;

    if (existsSync(searchDir)) {
      this.searchDir(searchDir, k, extensions, caseSensitive, hits, limit);
      totalFiles = hits.reduce(
        (set, h) => set.add(h.file),
        new Set<string>(),
      ).size;
    }

    // 排序：相关性高的在前
    hits.sort((a, b) => b.score - a.score);

    return {
      keyword,
      hits: hits.slice(0, limit),
      totalFiles,
      tookMs: Date.now() - startMs,
    };
  }

  /**
   * 快速搜索（返回精简摘要）
   */
  quickSearch(keyword: string, maxHits = 10): string[] {
    const result = this.search(keyword, { limit: maxHits });
    return result.hits.map(
      (h) => `${h.file}:${h.line}: ${h.content.slice(0, 150)}`,
    );
  }

  // --------------- 内部 ---------------

  private searchDir(
    dir: string,
    keyword: string,
    extensions: string[],
    caseSensitive: boolean,
    hits: SearchHit[],
    limit: number,
  ): void {
    if (hits.length >= limit * 2) return; // 多收一倍用于排序

    if (!existsSync(dir)) return;

    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (hits.length >= limit * 2) return;

      const full = join(dir, entry.name);

      // 跳过隐藏目录
      if (entry.name.startsWith(".") && entry.isDirectory()) continue;

      if (entry.isDirectory()) {
        this.searchDir(full, keyword, extensions, caseSensitive, hits, limit);
      } else if (this.matchesExt(entry.name, extensions)) {
        this.searchFile(full, keyword, caseSensitive, hits);
      }
    }
  }

  private searchFile(
    filePath: string,
    keyword: string,
    caseSensitive: boolean,
    hits: SearchHit[],
  ): void {
    let content: string;
    try {
      content = readFileSync(filePath, "utf-8");
    } catch {
      return;
    }

    const compare = caseSensitive ? content : content.toLowerCase();
    if (!compare.includes(keyword)) return;

    const lines = content.split("\n");
    const relPath = relative(this.baseDir, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      const cmpLine = caseSensitive ? line : line.toLowerCase();

      if (cmpLine.includes(keyword)) {
        // 计算相关性分数
        let score = 0.5; // base
        if (cmpLine.startsWith(keyword)) score += 0.2;
        if (relPath.includes("spec") || relPath.includes("knowledge")) score += 0.2;
        if (relPath.includes("changelog")) score += 0.1;

        const keywordCount = (
          cmpLine.match(new RegExp(this.escapeRegExp(keyword), "g")) || []
        ).length;
        score += Math.min(keywordCount * 0.05, 0.2);

        hits.push({
          file: relPath,
          line: i + 1,
          content: line.trim().slice(0, 200),
          score: Math.min(score, 1),
        });

        // 每个文件最多 10 条命中
        if (hits.filter((h) => h.file === relPath).length >= 10) break;
      }
    }
  }

  private matchesExt(filename: string, extensions: string[]): boolean {
    const lower = filename.toLowerCase();
    return extensions.some((ext) => lower.endsWith(ext.toLowerCase()));
  }

  private escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
}
