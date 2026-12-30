import { parseGoodbye, parsePing, parseStep, STEPS, utcDay } from "./ping";
import { COUNT_GOODBYE, COUNT_PING, COUNT_STEP, KEEP_NOTE } from "./queries";

interface Env {
  DB: D1Database;
  PINGS?: RateLimit;
}

// The pages that may send an answer to "Why are you leaving?".
const ORIGINS = new Set(["https://lpm.cx", "https://www.lpm.cx", "http://localhost:3000"]);

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const today = utcDay(new Date());
    if (url.pathname === "/ping") {
      if (request.method !== "GET") return reply(405);
      const ping = parsePing(url.searchParams, today);
      if (!ping) return reply(400);
      if (!(await allowed(request, env, "ping"))) return reply(429);
      await env.DB.prepare(COUNT_PING)
        .bind(
          today,
          ping.version,
          ping.os,
          ping.arch,
          ping.kind,
          ping.cohort,
          ping.age,
          ping.weeks,
          ping.weekly,
          ping.monthly,
          ping.installs,
          ping.tracked,
          ...STEPS.map((step) => ping.steps[step]),
        )
        .run();
      return reply(204);
    }
    if (url.pathname === "/step") {
      if (request.method !== "GET") return reply(405);
      const step = parseStep(url.searchParams);
      if (!step) return reply(400);
      if (!(await allowed(request, env, "step"))) return reply(429);
      await env.DB.prepare(COUNT_STEP).bind(today, step.version, step.os, step.step, step.age).run();
      return reply(204);
    }
    if (url.pathname === "/bye") {
      const origin = request.headers.get("origin") ?? "";
      const cors = ORIGINS.has(origin) ? { "access-control-allow-origin": origin, vary: "origin" } : undefined;
      if (request.method !== "POST") return reply(405, cors);
      const goodbye = parseGoodbye(new URLSearchParams(await request.text()));
      if (!goodbye) return reply(400, cors);
      if (!(await allowed(request, env, "bye"))) return reply(429, cors);
      const at = [today, goodbye.version, goodbye.os, goodbye.reason] as const;
      const writes = [env.DB.prepare(COUNT_GOODBYE).bind(...at)];
      if (goodbye.note) writes.push(env.DB.prepare(KEEP_NOTE).bind(...at, goodbye.note));
      await env.DB.batch(writes);
      return reply(204, cors);
    }
    return reply(404);
  },
} satisfies ExportedHandler<Env>;

// The address only keys the rate limit for a minute; it is never stored.
async function allowed(request: Request, env: Env, route: string): Promise<boolean> {
  const ip = request.headers.get("cf-connecting-ip") ?? "";
  return !env.PINGS || (await env.PINGS.limit({ key: `${route}:${ip}` })).success;
}

function reply(status: number, headers?: Record<string, string>): Response {
  return new Response(null, { status, headers: { "cache-control": "no-store", ...headers } });
}
