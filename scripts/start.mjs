// Serves both built sites here: wallet on 5173, shops on 5174. Run "npm run build:local" first.
import { spawn } from "node:child_process";
const serve = (mode) => spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--mode", mode], { stdio: "inherit" });
const both = [serve("wallet"), serve("shops")];
for (const end of ["SIGINT", "SIGTERM"]) process.on(end, () => { both.forEach((p) => p.kill()); process.exit(); });
