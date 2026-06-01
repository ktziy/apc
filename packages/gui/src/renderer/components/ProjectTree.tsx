// ============================================================
// @apc/gui — ProjectTree 组件
// 展示 Agent 树状层级
// ============================================================

import React from "react";

interface TreeNode {
  id: string;
  name: string;
  template: string;
  level: number;
  parent: string | null;
  children: string[];
  status: string;
}

interface Props {
  nodes: TreeNode[];
  selectedAgent: string | null;
  onSelect: (agentId: string | null) => void;
}

export default function ProjectTree({ nodes, selectedAgent, onSelect }: Props) {
  if (nodes.length === 0) {
    return (
      <div style={{ flex: 1, padding: 16, color: "#585b70", fontSize: 13 }}>
        <p>等待初始化…</p>
        <p style={{ fontSize: 11 }}>
          连接到 Gateway 后将自动加载团队结构
        </p>
      </div>
    );
  }

  // 找根节点（无 parent 的）并按层级排序
  const roots = nodes.filter((n) => n.parent === null);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div
      style={{
        flex: 1,
        overflow: "auto",
        padding: "8px 0",
        fontSize: 13,
      }}
    >
      <div style={{ marginTop: 4 }}>
        {roots.map((root) => renderNode(root, nodeMap, selectedAgent, onSelect, 0))}
      </div>
    </div>
  );
}

function renderNode(
  node: TreeNode,
  nodeMap: Map<string, TreeNode>,
  selected: string | null,
  onSelect: (id: string | null) => void,
  depth: number,
): React.ReactNode {
  const isSelected = selected === node.id;
  const indent = depth * 16;

  const roleEmoji: Record<string, string> = {
    chief: "👑",
    spec: "📄",
    "lead-frontend": "🎨",
    "lead-backend": "⚙️",
    "lead-qa": "🧪",
    "dev-ui": "🖌️",
    "dev-fe": "🧩",
    "dev-api": "🔌",
    "dev-db": "🗄️",
    "dev-test": "✅",
    info: "📡",
  };

  const emoji = roleEmoji[node.template] ?? "🤖";
  const statusDot = node.status === "working" ? "🟡"
    : node.status === "waiting_review" ? "🔵"
    : "⚪";

  return (
    <div key={node.id}>
      <div
        onClick={() => onSelect(node.id)}
        style={{
          padding: "6px 16px",
          paddingLeft: 16 + indent,
          cursor: "pointer",
          background: isSelected ? "#313244" : "transparent",
          color: isSelected ? "#cdd6f4" : "#a6adc8",
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontWeight: isSelected ? "bold" : "normal",
          fontSize: 13,
        }}
        title={`${node.name} (${node.template})`}
      >
        <span style={{ fontSize: 12 }}>{statusDot}</span>
        <span>{emoji}</span>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {node.id}
        </span>
      </div>

      {/* 渲染子节点 */}
      {node.children.map((childId) => {
        const child = nodeMap.get(childId);
        if (!child) return null;
        return renderNode(child, nodeMap, selected, onSelect, depth + 1);
      })}
    </div>
  );
}
