import { handle, type Env } from "../../../../server/payer.ts";

export const onRequest = ({ request, env }: { request: Request; env: Env }) =>
  handle(request, env, request.headers.get("cf-connecting-ip") ?? "unknown");
