// ============================================================
// @apc/gui — WelcomeScreen
// 启动时选择"创建新项目"或"打开已有项目"
// ============================================================

import { useState } from "react";

interface Props {
  onNewProject: (folderPath: string) => void;
  onOpenProject: (folderPath: string) => void;
}

export default function WelcomeScreen({ onNewProject, onOpenProject }: Props) {
  const [mode, setMode] = useState<"idle" | "new" | "open">("idle");
  const [path, setPath] = useState("");

  function submit() {
    const p = path.trim();
    if (!p) return;
    if (mode === "new") onNewProject(p);
    else onOpenProject(p);
  }

  if (mode === "idle") {
    return (
      <div style={styles.wrapper}>
        <div style={styles.card}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🤖</div>
          <h1 style={styles.title}>APC</h1>
          <p style={styles.subtitle}>AI Project Conductor</p>
          <p style={styles.desc}>
            多智能体协作开发系统<br />
            PM 提需求，AI 团队帮你写代码
          </p>

          <div style={styles.buttons}>
            <button onClick={() => setMode("new")} style={styles.btn}>
              <span style={{ fontSize: 20 }}>🆕</span>
              创建新项目
            </button>
            <button onClick={() => setMode("open")} style={{ ...styles.btn, ...styles.btnSecondary }}>
              <span style={{ fontSize: 20 }}>📂</span>
              打开已有项目
            </button>
          </div>

          <p style={styles.hint}>
            新项目：选择一个文件夹路径<br />
            已有项目：选择包含 <code>.apc/</code> 目录的文件夹
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.wrapper}>
      <div style={styles.card}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>{mode === "new" ? "🆕" : "📂"}</div>
        <h1 style={styles.title}>{mode === "new" ? "创建新项目" : "打开已有项目"}</h1>

        <input
          type="text"
          value={path}
          onChange={(e) => setPath(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="C:\Users\asus\my-project"
          autoFocus
          style={styles.input}
        />

        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button onClick={() => setMode("idle")} style={{ ...styles.btn, ...styles.btnSecondary, flex: 1 }}>
            返回
          </button>
          <button onClick={submit} disabled={!path.trim()} style={{
            ...styles.btn, flex: 1,
            opacity: path.trim() ? 1 : 0.5,
            cursor: path.trim() ? "pointer" : "not-allowed",
          }}>
            确定
          </button>
        </div>

        <p style={styles.hint}>
          输入完整的文件夹路径，例如 <code>D:\projects\my-app</code>
        </p>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    height: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#11111b",
  },
  card: {
    textAlign: "center",
    padding: "48px 64px",
    borderRadius: 16,
    background: "#1e1e2e",
    border: "1px solid #313244",
    maxWidth: 460,
    minWidth: 400,
  },
  title: {
    margin: "0 0 20px",
    fontSize: 22,
    fontWeight: "bold",
    color: "#cdd6f4",
  },
  subtitle: {
    margin: "4px 0 16px",
    fontSize: 14,
    color: "#a6adc8",
  },
  desc: {
    fontSize: 13,
    color: "#585b70",
    lineHeight: 1.6,
    marginBottom: 24,
  },
  buttons: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  btn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: "14px 24px",
    border: "none",
    borderRadius: 10,
    background: "#cba6f7",
    color: "#1e1e2e",
    fontSize: 15,
    fontWeight: "bold",
    cursor: "pointer",
  },
  btnSecondary: {
    background: "#313244",
    color: "#cdd6f4",
  },
  input: {
    width: "100%",
    padding: "10px 14px",
    borderRadius: 8,
    border: "1px solid #45475a",
    background: "#11111b",
    color: "#cdd6f4",
    fontSize: 14,
    outline: "none",
    fontFamily: "monospace",
  },
  hint: {
    marginTop: 16,
    fontSize: 11,
    color: "#585b70",
    lineHeight: 1.6,
  },
};
