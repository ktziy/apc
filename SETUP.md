# APC 安装运行指南

## 你的电脑需要

- **Node.js** ≥ 18 → https://nodejs.org （装 LTS 版）
- **pnpm** → 装了 Node 后，在终端运行：`npm install -g pnpm`

## 步骤

### 1. 把 apc 文件夹复制到你电脑上

整个 `apc/` 文件夹，放到你方便的位置，比如 `D:\apc\`

### 2. 安装依赖

```bash
cd apc
pnpm install
```

> 首次会下载 Electron（~180MB），需要能访问 GitHub。大概 2-3 分钟。

### 3. 配置 LLM

编辑 `.apc/llm.json`：

```json
{
  "baseUrl": "https://api.deepseek.com",
  "apiKey": "你的API密钥",
  "model": "deepseek-v4-flash"
}
```

### 4. 启动

```bash
pnpm start
```

这个命令会同时启动 Gateway 和 Electron 窗口。

或者分步启动调试：

```bash
# 终端1
pnpm dev:gateway

# 终端2
pnpm electron
```

### 5. 打包 .exe（可选）

```bash
pnpm package
```

输出在 `packages/gui/release/APC-x.x.x-Setup.exe`

---

## 如果有问题

- 确认 `.apc/llm.json` 配置正确
- 确认 API key 有效
- 试一下：`pnpm build`（先编译所有包）
