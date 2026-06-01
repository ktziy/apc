// ============================================================
// @apc/gui — App 根组件 v3
// 多会话切换：每个 Agent 独立聊天线程
// ============================================================

import { useState, useEffect, useRef } from "react";
import { useWebSocket } from "./hooks/useWebSocket";
import ProjectTree from "./components/ProjectTree";
import ChatPanel from "./components/ChatPanel";
import ReviewPanel from "./components/ReviewPanel";
import CodeViewer from "./components/CodeViewer";
import WelcomeScreen from "./components/WelcomeScreen";

const WS_URL = "ws://127.0.0.1:3080/ws";

export default function App() {
  const { connected, events, send, clearEvents } = useWebSocket(WS_URL);
  const [projectLoaded, setProjectLoaded] = useState(false);
  const [projectPath, setProjectPath] = useState("");
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [activeTab, setActiveTab] = useState<"chat" | "review" | "code">("chat");
  const [codeContent, setCodeContent] = useState("");
  const [codeTitle, setCodeTitle] = useState("");
  const [initialized, setInitialized] = useState(false);
  // 当前对话对象：null=全局(Chief)
  const [activeConv, setActiveConv] = useState<string | null>(null);
  // 所有对话线程：{ [agentId|"__global__"]: ChatMsg[] }
  const [threads, setThreads] = useState<Record<string, ChatMsg[]>>({});
  // 消息ID计数器（避免 Date.now() 重复）
  const msgIdRef = useRef(0);

  function getConvKey(agentId: string | null): string {
    return agentId ?? "__global__";
  }

  function getCurrentMessages(): ChatMsg[] {
    return threads[getConvKey(activeConv)] ?? [];
  }

  function addMsg(agentId: string | null, role: string, content: string) {
    const key = getConvKey(agentId);
    const id = String(++msgIdRef.current);
    setThreads(prev => ({
      ...prev,
      [key]: [...(prev[key] ?? []), {
        id,
        role,
        content,
        time: new Date().toLocaleTimeString(),
      }],
    }));
  }

  // 处理服务端事件（处理所有积压事件，避免最新事件被吞）
  useEffect(() => {
    if (events.length === 0) return;
    // 快照当前事件列表
    const snapshot = [...events];
    // 立即清空，防止重复处理
    clearEvents();

    for (const evt of snapshot) {
      switch (evt.type) {
        case "connected":
          addMsg(null, "system", "✅ 已连接到 APC Gateway");
          if (!initialized) setInitialized(true);
          break;

        case "project_ready":
          addMsg(null, "system", `📁 ${evt.payload.message}`);
          break;

        case "reply": {
          const content = evt.payload.content as string | undefined;
          const from = evt.payload.from as string | undefined;
          console.log("[App] reply event:", { from, contentLen: content?.length });
          if (content) {
            const convId = from === "user" || !from ? null : from.replace("agent:", "");
            addMsg(convId, from === "user" ? "user" : "agent", content);
            if (convId !== null) {
              addMsg(null, "agent", content);
            }
          }
          const codeMatch = content?.match(/```(\w+)?\n([\s\S]*?)```/);
          if (codeMatch) {
            setCodeTitle("Agent 回复代码");
            setCodeContent(codeMatch[2]!);
          }
          break;
        }

        case "tree_update": {
          const t = evt.payload.tree as { agents: RawAgent[] } | undefined;
          if (t) setTree(t.agents.map(a => ({ ...a })));
          break;
        }

        case "task_update": {
          const task = evt.payload.task as Record<string, unknown> | undefined;
          if (task && task.status === "submitted") {
            setReviews(prev => [...prev, {
              taskId: task.id as string, title: task.title as string,
              status: "submitted", assignee: task.assignee as string, summary: "",
            }]);
          }
          break;
        }

        case "error":
          addMsg(null, "system", `❌ ${evt.payload.message}`);
          break;
      }
    }
  }, [events.length]);

  // 发送消息
  function handleSend(text: string) {
    addMsg(activeConv, "user", text);
    send("chat", { content: text, target: activeConv ?? undefined });
  }

  // 切换对话对象
  function handleSelectAgent(agentId: string | null) {
    setActiveConv(agentId);
  }

  // 项目初始化
  function handleNewProject(path: string) {
    setProjectPath(path);
    setProjectLoaded(true);
    addMsg(null, "system", `新项目: ${path}`);
    sendWhenReady("project_init", { path });
  }

  function handleOpenProject(path: string) {
    setProjectPath(path);
    setProjectLoaded(true);
    addMsg(null, "system", `打开项目: ${path}`);
    sendWhenReady("project_open", { path });
  }

  // 确保 WebSocket 连上后再发消息
  function sendWhenReady(type: string, payload: Record<string, unknown>) {
    if (connected) {
      send(type, payload);
    } else {
      const retry = setInterval(() => {
        if (connected) {
          clearInterval(retry);
          send(type, payload);
        }
      }, 300);
      setTimeout(() => clearInterval(retry), 15000);
    }
  }

  const handleReview = (taskId: string, verdict: "pass" | "reject", comments: string) => {
    send("chat", {
      content: `${verdict === "pass" ? "审核通过" : "审核驳回"}: ${comments || "无意见"}`,
      target: activeConv ?? undefined,
    });
    setReviews(prev => prev.filter(r => r.taskId !== taskId));
  };

  const statusColor = connected ? "#4ade80" : "#f87171";
  const convLabel = activeConv ? `@${activeConv}` : "@Chief";
  const tabs: Array<{ key: typeof activeTab; label: string; badge?: number }> = [
    { key: "chat", label: `💬 ${convLabel}` },
    { key: "review", label: "📋 审核", badge: reviews.length },
    { key: "code", label: "📄 代码" },
  ];

  return (
    <>
      {!projectLoaded && (
        <WelcomeScreen onNewProject={handleNewProject} onOpenProject={handleOpenProject} />
      )}

      {projectLoaded && (
        <div style={{ display: "flex", height: "100vh", fontFamily: "system-ui, sans-serif" }}>
          {/* 侧边栏 */}
          <aside style={{ width: 260, background: "#1e1e2e", color: "#cdd6f4", display: "flex", flexDirection: "column", borderRight: "1px solid #313244" }}>
            <div style={{ padding: "16px", borderBottom: "1px solid #313244" }}>
              <h1 style={{ margin: 0, fontSize: 18, fontWeight: "bold" }}>🤖 APC</h1>
              <div style={{ marginTop: 6, fontSize: 12, color: "#a6adc8" }}>
                <span style={{ color: statusColor }}>●</span> {connected ? "已连接" : "未连接"}
              </div>
            </div>

            {/* 全局对话按钮 */}
            <div onClick={() => setActiveConv(null)} style={sidebarItemStyle(activeConv === null)}>
              🏠 全局 (Chief)
            </div>

            <ProjectTree nodes={tree} selectedAgent={activeConv} onSelect={handleSelectAgent} />

            <div style={{ padding: 12, borderTop: "1px solid #313244", fontSize: 11, color: "#585b70" }}>
              {convLabel} · v0.3.0
            </div>
          </aside>

          {/* 主区域 */}
          <main style={{ flex: 1, display: "flex", flexDirection: "column", background: "#11111b" }}>
            <div style={{ display: "flex", borderBottom: "1px solid #313244", background: "#1e1e2e" }}>
              {tabs.map(tab => (
                <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                  style={tabStyle(activeTab === tab.key)}>
                  {tab.label}
                  {tab.badge ? <span style={badgeStyle}>{tab.badge}</span> : null}
                </button>
              ))}
            </div>

            <div style={{ flex: 1, overflow: "auto" }}>
              {activeTab === "chat" && (
                <ChatPanel messages={getCurrentMessages()} onSend={handleSend} connected={connected} />
              )}
              {activeTab === "review" && (
                <ReviewPanel items={reviews}
                  onApprove={(id, c) => handleReview(id, "pass", c)}
                  onReject={(id, c) => handleReview(id, "reject", c)} />
              )}
              {activeTab === "code" && (
                <div style={{ padding: 16 }}>
                  {codeContent ? <CodeViewer title={codeTitle || "代码"} content={codeContent} /> : (
                    <div style={{ color: "#585b70", fontSize: 13, textAlign: "center", padding: 40 }}>
                      📄 Agent 回复中的代码块会自动显示在这里
                    </div>
                  )}
                </div>
              )}
            </div>
          </main>
        </div>
      )}
    </>
  );
}

// --------------- 样式 ---------------

function sidebarItemStyle(active: boolean): React.CSSProperties {
  return {
    padding: "8px 16px",
    cursor: "pointer",
    background: active ? "#313244" : "transparent",
    color: active ? "#cdd6f4" : "#a6adc8",
    fontSize: 13,
    fontWeight: active ? "bold" : "normal",
    display: "flex", alignItems: "center", gap: 6,
    borderRadius: 4, margin: "4px 8px",
  };
}

function tabStyle(active: boolean): React.CSSProperties {
  return {
    padding: "10px 20px", border: "none",
    borderBottom: active ? "2px solid #cba6f7" : "2px solid transparent",
    background: active ? "#11111b" : "transparent",
    color: active ? "#cba6f7" : "#a6adc8",
    cursor: "pointer", fontSize: 13,
    fontWeight: active ? "bold" : "normal",
    display: "flex", alignItems: "center", gap: 6,
  };
}

const badgeStyle: React.CSSProperties = {
  background: "#f38ba8", color: "#1e1e2e",
  padding: "1px 6px", borderRadius: 10, fontSize: 10, fontWeight: "bold",
};

// --------------- 类型 ---------------

interface RawAgent { id: string; name: string; template: string; level: number; parent: string | null; children: string[]; status: string; }
interface TreeNode { id: string; name: string; template: string; level: number; parent: string | null; children: string[]; status: string; }
interface ChatMsg { id: string; role: string; content: string; time: string; }
interface ReviewItem { taskId: string; title: string; status: string; assignee: string; summary: string; }
