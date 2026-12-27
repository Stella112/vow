// Builds both sites and the server side by side. "local" makes them point at localhost.
import { spawn } from "node:child_process";
const env = { ...process.env, ...(process.argv[2] === "local" ? { VOW_LOCAL: "1" } : {}) };
const build = (...options) => new Promise((done) => spawn(process.execPath, ["node_modules/vite/bin/vite.js", "build", ...options], { stdio: "inherit", env }).on("exit", done));
const sites = await Promise.all([build("--mode", "wallet"), build("--mode", "shops"), build("--config", "vite.server.config.ts")]);
process.exitCode = Math.max(...sites.map((c) => c ?? 1));
