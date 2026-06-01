// ============================================================
// @apc/llm — 配置读取
// 从项目根目录 .apc/llm.json 读取并校验
// ============================================================

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { LLMConfig } from "./types.js";
import { ConfigError } from "./types.js";

/**
 * 从指定目录读取 llm.json
 * @param projectDir .apc 所在的父目录（项目根目录）
 */
export function loadConfig(projectDir: string): LLMConfig {
  const configPath = join(projectDir, "llm.json");

  let raw: string;
  try {
    raw = readFileSync(configPath, "utf-8");
  } catch {
    throw new ConfigError(
      `无法读取 LLM 配置: ${configPath}\n` +
        `请在项目根目录创建 llm.json 文件，内容格式:\n` +
        `{ "baseUrl": "https://api.xxx.com", "apiKey": "sk-xxx", "model": "xxx" }`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ConfigError(`LLM 配置 JSON 格式错误: ${configPath}`);
  }

  const config = parsed as Record<string, unknown>;

  // 校验必填字段
  if (!config.baseUrl || typeof config.baseUrl !== "string") {
    throw new ConfigError("llm.json 缺少必填字段: baseUrl");
  }
  if (!config.apiKey || typeof config.apiKey !== "string") {
    throw new ConfigError("llm.json 缺少必填字段: apiKey");
  }
  if (!config.model || typeof config.model !== "string") {
    throw new ConfigError("llm.json 缺少必填字段: model");
  }

  return {
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    model: config.model,
    defaults: validateDefaults(config.defaults),
    roles: validateRoles(config.roles),
  };
}

function validateDefaults(
  val: unknown,
): LLMConfig["defaults"] {
  if (!val || typeof val !== "object") return undefined;
  const d = val as Record<string, unknown>;
  const result: NonNullable<LLMConfig["defaults"]> = {};
  if (typeof d.temperature === "number") result.temperature = d.temperature;
  if (typeof d.maxTokens === "number") result.maxTokens = d.maxTokens;
  if (typeof d.topP === "number") result.topP = d.topP;
  return result;
}

function validateRoles(
  val: unknown,
): LLMConfig["roles"] {
  if (!val || typeof val !== "object") return undefined;
  const roles = val as Record<string, unknown>;
  const result: NonNullable<LLMConfig["roles"]> = {};
  for (const [key, role] of Object.entries(roles)) {
    if (!role || typeof role !== "object") continue;
    const r = role as Record<string, unknown>;
    result[key] = {};
    if (typeof r.model === "string") result[key]!.model = r.model;
    if (typeof r.temperature === "number")
      result[key]!.temperature = r.temperature;
    if (typeof r.maxTokens === "number") result[key]!.maxTokens = r.maxTokens;
  }
  return result;
}
