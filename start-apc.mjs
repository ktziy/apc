// start-apc.mjs — 一键启动 Gateway + Electron
import { GatewayServer } from "./packages/gateway/dist/index.js";
import { spawn } from "node:child_process";
import { join } from "node:path";

const gw = new GatewayServer();
gw.start({ port: 3080 });

setTimeout(() => {
  const electron = join(
    "node_modules", ".pnpm", "electron@33.0.0",
    "node_modules", "electron", "dist", "electron.exe"
  );
  spawn(electron, ["packages/gui"], {
    cwd: process.cwd(),
    stdio: "inherit",
  });
}, 1000);
