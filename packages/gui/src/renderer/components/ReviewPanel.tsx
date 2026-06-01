// ============================================================
// @apc/gui — ReviewPanel 组件
// PM 审核面板
// ============================================================

import { useState } from "react";

interface ReviewItem {
  taskId: string;
  title: string;
  status: string;
  assignee: string;
  summary: string;
}

interface Props {
  items: ReviewItem[];
  onApprove: (taskId: string, comments: string) => void;
  onReject: (taskId: string, comments: string) => void;
}

export default function ReviewPanel({ items, onApprove, onReject }: Props) {
  if (items.length === 0) {
    return (
      <div style={{ padding: 16, color: "#585b70", fontSize: 13 }}>
        📋 暂无待审核任务
      </div>
    );
  }

  return (
    <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
      <div
        style={{
          fontSize: 14,
          fontWeight: "bold",
          color: "#cdd6f4",
          paddingBottom: 8,
          borderBottom: "1px solid #313244",
        }}
      >
        📋 待审核 ({items.length})
      </div>

      {items.map((item) => (
        <ReviewCard
          key={item.taskId}
          item={item}
          onApprove={(c) => onApprove(item.taskId, c)}
          onReject={(c) => onReject(item.taskId, c)}
        />
      ))}
    </div>
  );
}

function ReviewCard({
  item,
  onApprove,
  onReject,
}: {
  item: ReviewItem;
  onApprove: (c: string) => void;
  onReject: (c: string) => void;
}) {
  const [comment, setComment] = useState("");

  const statusColors: Record<string, string> = {
    pending: "#f9e2af",
    in_progress: "#89b4fa",
    submitted: "#cba6f7",
    passed: "#a6e3a1",
    rejected: "#f38ba8",
  };

  return (
    <div
      style={{
        border: "1px solid #313244",
        borderRadius: 8,
        padding: 12,
        background: "#1e1e2e",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontWeight: "bold", color: "#cdd6f4", fontSize: 13 }}>
          {item.title}
        </span>
        <span
          style={{
            padding: "2px 8px",
            borderRadius: 4,
            fontSize: 11,
            background: statusColors[item.status] + "22",
            color: statusColors[item.status],
          }}
        >
          {item.status}
        </span>
      </div>

      <div style={{ fontSize: 12, color: "#a6adc8", marginBottom: 6 }}>
        {item.summary.slice(0, 200)}
        {item.summary.length > 200 ? "…" : ""}
      </div>

      <div style={{ fontSize: 11, color: "#585b70", marginBottom: 8 }}>
        负责人: {item.assignee} · 任务: {item.taskId}
      </div>

      <input
        type="text"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="审核意见（可选）"
        style={{
          width: "100%",
          padding: "6px 10px",
          borderRadius: 6,
          border: "1px solid #313244",
          background: "#11111b",
          color: "#cdd6f4",
          fontSize: 12,
          marginBottom: 8,
          outline: "none",
        }}
      />

      <div style={{ display: "flex", gap: 8 }}>
        <button
          onClick={() => { onApprove(comment); setComment(""); }}
          style={{
            flex: 1,
            padding: "6px 12px",
            borderRadius: 6,
            border: "none",
            background: "#a6e3a1",
            color: "#1e1e2e",
            cursor: "pointer",
            fontWeight: "bold",
            fontSize: 12,
          }}
        >
          ✅ 通过
        </button>
        <button
          onClick={() => { onReject(comment); setComment(""); }}
          style={{
            flex: 1,
            padding: "6px 12px",
            borderRadius: 6,
            border: "none",
            background: "#f38ba8",
            color: "#1e1e2e",
            cursor: "pointer",
            fontWeight: "bold",
            fontSize: 12,
          }}
        >
          ❌ 驳回
        </button>
      </div>
    </div>
  );
}
