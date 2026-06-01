// ============================================================
// @apc/gui — Preload 桥接
// ============================================================

import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("apc", {
  getWsUrl: () => "ws://127.0.0.1:3080/ws",
  openExternal: (url: string) => ipcRenderer.invoke("open-external", url),
  selectFolder: () => ipcRenderer.invoke("select-folder"),
});
