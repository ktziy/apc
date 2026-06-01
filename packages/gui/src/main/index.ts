// ============================================================
// @apc/gui — Electron 主进程
// ============================================================

import { app, BrowserWindow, ipcMain, shell, dialog } from "electron";
import { join, dirname } from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  const preloadPath = join(__dirname, "../preload/index.js");
  const rendererPath = join(__dirname, "../renderer/index.html");

  console.log("[main] preload:", preloadPath, "exists:", existsSync(preloadPath));
  console.log("[main] renderer:", rendererPath, "exists:", existsSync(rendererPath));

  if (!existsSync(rendererPath)) {
    console.error("[main] FATAL: renderer not found at", rendererPath);
    app.quit();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: "APC — AI Project Conductor",
    backgroundColor: "#11111b",
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(rendererPath);

  mainWindow.webContents.on("did-finish-load", () => {
    console.log("[main] Window loaded successfully");
  });

  mainWindow.webContents.on("did-fail-load", (_e, code, desc) => {
    console.error("[main] Load failed:", code, desc);
  });
}

ipcMain.handle("open-external", (_e, url: string) => {
  shell.openExternal(url);
});

ipcMain.handle("select-folder", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openDirectory"],
    title: "选择项目文件夹",
  });
  return result.canceled ? null : result.filePaths[0] ?? null;
});

app.whenReady().then(() => {
  console.log("[main] app ready, creating window");
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
