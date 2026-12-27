// The fee payer as one Cloudflare Pages file, `_worker.js`. `_routes.json` sends only /api/* here.
import { handle, type Env } from "./payer.ts";

export default {
  fetch(request: Request, env: Env) {
    // One home or office has a whole block of IPv6 addresses, so count the block.
    const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
    return handle(request, env, ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip);
  },
};
