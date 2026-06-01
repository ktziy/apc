// ============================================================
// @apc/gui — ChatPanel 组件
// 消息展示 + 输入框
// ============================================================

import { useState, useRef, useEffect } from "react";

interface ChatMessage {
  id: string;
  role: string;
  content: string;
  time: string;
}

interface Props {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  connected: boolean;
}

export default function ChatPanel({ messages, onSend, connected }: Props) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function handleSubmit() {
    const text = input.trim();
    if (!text || !connected) return;
    onSend(text);
    setInput("");
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  const roleColors: Record<string, string> = {
    user: "#89b4fa",
    agent: "#a6e3a1",
    system: "#f9e2af",
  };

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        height: "100%",
      }}
    >
      {/* 消息列表 */}
      <div
        style={{
          flex: 1,
          overflow: "auto",
          padding: 16,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        {messages.length === 0 && (
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#585b70",
              fontSize: 14,
              textAlign: "center",
              lineHeight: 1.8,
            }}
          >
            <div>
              <p style={{ fontSize: 28, marginBottom: 8 }}>🤖</p>
              <p>欢迎使用 APC</p>
              <p style={{ fontSize: 12 }}>
                {connected
                  ? "输入需求，AI 团队将帮你构建项目"
                  : "正在连接 Gateway…"}
              </p>
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: msg.role === "user" ? "flex-end" : "flex-start",
            }}
          >
            <div
              style={{
                maxWidth: "75%",
                padding: "10px 14px",
                borderRadius: 12,
                background:
                  msg.role === "user"
                    ? "#1e1e2e"
                    : msg.role === "system"
                      ? "#1a1a2e"
                      : "#181825",
                border: "1px solid #313244",
                color: roleColors[msg.role] ?? "#cdd6f4",
                fontSize: 13,
                lineHeight: 1.5,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              <div
                style={{
                  fontSize: 10,
                  color: "#585b70",
                  marginBottom: 4,
                  textTransform: "uppercase",
                }}
              >
                {msg.role} · {msg.time}
              </div>
              {msg.content}
            </div>
          </div>
        ))}

        <div ref={bottomRef} />
      </div>

      {/* 输入框 */}
      <div
        style={{
          padding: "12px 16px",
          borderTop: "1px solid #313244",
          background: "#11111b",
          display: "flex",
          gap: 8,
        }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={connected ? "输入需求或指令…" : "未连接…"}
          disabled={!connected}
          style={{
            flex: 1,
            padding: "10px 14px",
            borderRadius: 8,
            border: "1px solid #313244",
            background: "#1e1e2e",
            color: "#cdd6f4",
            fontSize: 13,
            outline: "none",
          }}
        />
        <button
          onClick={handleSubmit}
          disabled={!connected || !input.trim()}
          style={{
            padding: "10px 20px",
            borderRadius: 8,
            border: "none",
            background:
              connected && input.trim() ? "#cba6f7" : "#313244",
            color:
              connected && input.trim() ? "#1e1e2e" : "#585b70",
            cursor:
              connected && input.trim() ? "pointer" : "not-allowed",
            fontWeight: "bold",
            fontSize: 13,
          }}
        >
          发送
        </button>
      </div>
    </div>
  );
}
