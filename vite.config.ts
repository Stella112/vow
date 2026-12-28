// One build for the wallet, one for the shops: `vite build --mode wallet` or `--mode shops`.
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import { defineConfig, loadEnv, type Connect, type PreviewServer, type ViteDevServer } from "vite";
import { keepLoans } from "./server/loans.ts";
import { keepPairs } from "./server/pairs.ts";
import { handle, type Env } from "./server/payer.ts";

const LOCAL = { wallet: "http://localhost:5173", shops: "http://localhost:5174" };

/** Runs the same fee payer code as server/main.ts. */
function feePayer(env: Env): Connect.NextHandleFunction {
  return (req: IncomingMessage, res: ServerResponse, next) => {
    if (!req.url?.startsWith("/api/")) return next();
    const parts: Buffer[] = [];
    req.on("data", (part: Buffer) => parts.push(part));
    req.on("end", async () => {
      const request = new Request(`http://${req.headers.host}${req.url}`, {
        method: req.method,
        headers: { origin: req.headers.origin ?? "" },
        body: req.method === "POST" ? Buffer.concat(parts) : undefined,
      });
      const reply = await handle(request, env, req.socket.remoteAddress ?? "local");
      res.writeHead(reply.status, Object.fromEntries(reply.headers));
      res.end(await reply.text());
    });
  };
}

export default defineConfig(({ mode, command, isPreview }) => {
  const site = mode === "shops" ? "shops" : "wallet";
  const root = resolve("web", site);
  const secrets = loadEnv(mode, process.cwd(), "") as unknown as Env;
  const local = command === "serve" || isPreview || process.env.VOW_LOCAL === "1";
  const urls = local ? LOCAL : { wallet: process.env.VOW_WALLET_URL, shops: process.env.VOW_SHOPS_URL };
  if (!urls.wallet || !urls.shops) throw new Error("Set VOW_WALLET_URL and VOW_SHOPS_URL, or VOW_LOCAL=1");
  // The same security headers as server/main.ts.
  const headers = Object.fromEntries(readFileSync(resolve(root, "public/_headers"), "utf8").split("\n").filter((l) => /^ {2}\S/.test(l)).map((l) => [l.slice(2, l.indexOf(":")), l.slice(l.indexOf(":") + 2).trim()]));
  const pages = site === "shops" ? ["index", "honest", "scam", "assistant"] : ["index"];
  const port = site === "shops" ? 5174 : 5173;
  return {
    root,
    define: {
      "import.meta.env.VITE_WALLET_URL": JSON.stringify(urls.wallet),
      "import.meta.env.VITE_SHOPS_URL": JSON.stringify(urls.shops),
    },
    server: { port, strictPort: true, fs: { allow: [process.cwd()] } },
    preview: { port, strictPort: true, headers },
    build: { outDir: resolve("dist", site), emptyOutDir: true, assetsInlineLimit: 0, modulePreload: { polyfill: false }, rollupOptions: { input: pages.map((p) => resolve(root, `${p}.html`)) } },
    plugins: [{
      name: "addresses",
      transformIndexHtml: (html: string) => html.replaceAll("__WALLET__", urls.wallet!).replaceAll("__SHOPS__", urls.shops!),
    }, ...(site === "wallet" ? [{
      name: "fee-payer",
      configureServer: (s: ViteDevServer) => void s.middlewares.use(feePayer(secrets)),
      configurePreviewServer: (s: PreviewServer) => {
        s.middlewares.use(feePayer(secrets));
        keepPairs(secrets, LOCAL.wallet);
        keepLoans(secrets, LOCAL.wallet);
      },
    }] : [])],
  };
});
