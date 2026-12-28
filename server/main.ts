// Serves both sites and the fee payer from one small program, behind a web server that adds HTTPS.
// `npm run build` bundles it into dist/server.mjs, which needs nothing installed except Node.
import { readFileSync, readdirSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import { extname, join } from "node:path";
import { keepPairs } from "./pairs.ts";
import { handle, type Env } from "./payer.ts";

const env = process.env as unknown as Env & Record<"VOW_WALLET_URL" | "VOW_SHOPS_URL" | "PORT", string>;
for (const name of ["VOW_WALLET_URL", "VOW_SHOPS_URL", "PORT", "DEPLOYER_SECRET", "ISSUER_SECRET", "RECOVERY_SECRET"] as const) {
  if (!env[name]) throw new Error(`${name} is not set`);
}
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const MOST = 100_000;

/** Every file is read once at the start, so no request can reach any other file. */
function site(folder: string) {
  const root = join(import.meta.dirname, folder);
  const headers = Object.fromEntries(readFileSync(join(root, "_headers"), "utf8").split(/\r?\n/).filter((l) => /^ {2}\S/.test(l))
    .map((l) => [l.slice(2, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
  const files = new Map(readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => TYPES[extname(f)])
    .map((f) => [`/${f.replaceAll("\\", "/")}`, { type: TYPES[extname(f)]!, body: readFileSync(join(root, f)) }]));
  return { headers, files };
}
const wallet = new URL(env.VOW_WALLET_URL);
const sites = new Map([[wallet.host, site("wallet")], [new URL(env.VOW_SHOPS_URL).host, site("shops")]]);

/** The last address is the one our own web server saw. Earlier ones can be made up by the visitor.
 * One home or office has a whole block of IPv6 addresses, so the block counts as one visitor. */
function visitor(req: IncomingMessage): string {
  const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress).split(",").at(-1)!.trim();
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
}

async function read(req: IncomingMessage): Promise<string | null> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req as AsyncIterable<Buffer>) {
    if ((size += part.length) > MOST) return null;
    parts.push(part);
  }
  return Buffer.concat(parts).toString("utf8");
}

createServer(async (req, res) => {
  try {
    const found = sites.get(req.headers.host ?? "");
    if (!found) return void res.writeHead(404).end();
    const path = (req.url ?? "/").split("?")[0]!;
    if (path.startsWith("/api/") && req.headers.host === wallet.host) {
      const body = await read(req);
      if (body === null) return void res.writeHead(413, { connection: "close" }).end();
      const reply = await handle(new Request(wallet.origin + path, {
        method: req.method, headers: { origin: req.headers.origin ?? "" }, body: req.method === "POST" ? body : undefined,
      }), env, visitor(req));
      return void res.writeHead(reply.status, Object.fromEntries(reply.headers)).end(await reply.text());
    }
    const file = found.files.get(path === "/" ? "/index.html" : path);
    if (!file || !["GET", "HEAD"].includes(req.method ?? "")) return void res.writeHead(404, found.headers).end();
    // File names under /assets/ change with their content.
    const cache = path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache";
    res.writeHead(200, { ...found.headers, "Content-Type": file.type, "Content-Length": file.body.length, "Cache-Control": cache }).end(req.method === "HEAD" ? undefined : file.body);
  } catch {
    // The visitor went away in the middle of a request.
    res.destroy();
  }
}).listen(Number(env.PORT), "127.0.0.1", () => console.log(`VOW is ready on port ${env.PORT}`));
keepPairs(env, wallet.origin);
