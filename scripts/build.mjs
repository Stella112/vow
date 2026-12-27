// Builds both sites side by side. "local" makes them point at localhost.
import { spawn } from "node:child_process";
const env = { ...process.env, ...(process.argv[2] === "local" ? { VOW_LOCAL: "1" } : {}) };
const build = (mode) => new Promise((done) => spawn(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--mode", mode], { stdio: "inherit", env }).on("exit", done));
process.exitCode = Math.max(...(await Promise.all([build("wallet"), build("shops")])).map((c) => c ?? 1));
