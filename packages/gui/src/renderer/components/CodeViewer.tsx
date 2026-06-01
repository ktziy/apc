// ============================================================
// @apc/gui — CodeViewer 组件
// 代码高亮查看器（P5 阶段用纯文本，P6 可升级 Monaco）
// ============================================================

import { useState } from "react";

interface Props {
  title?: string;
  content: string;
  language?: string;
  collapsed?: boolean;
}

export default function CodeViewer({
  title,
  content,
  language = "typescript",
  collapsed = false,
}: Props) {
  const [open, setOpen] = useState(!collapsed);

  if (!content) return null;

  return (
    <div
      style={{
        marginBottom: 12,
        border: "1px solid #313244",
        borderRadius: 8,
        overflow: "hidden",
        background: "#1e1e2e",
      }}
    >
      {/* 标题栏 */}
      <div
        onClick={() => setOpen(!open)}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          cursor: "pointer",
          background: "#181825",
          borderBottom: open ? "1px solid #313244" : "none",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
          <span style={{ color: "#cba6f7" }}>📄</span>
          <span style={{ color: "#cdd6f4" }}>{title ?? "代码"}</span>
          <span
            style={{
              background: "#313244",
              padding: "1px 6px",
              borderRadius: 4,
              color: "#a6adc8",
              fontSize: 10,
            }}
          >
            {language}
          </span>
        </div>
        <span style={{ color: "#585b70", fontSize: 11 }}>
          {open ? "收起 ▲" : "展开 ▼"}
        </span>
      </div>

      {/* 代码内容 */}
      {open && (
        <pre
          style={{
            margin: 0,
            padding: "12px 14px",
            overflow: "auto",
            maxHeight: 400,
            fontSize: 12,
            lineHeight: 1.5,
            fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
            color: "#cdd6f4",
            tabSize: 2,
          }}
        >
          <code>{content}</code>
        </pre>
      )}
    </div>
  );
}
