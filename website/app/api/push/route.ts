import {
  loadApnsConfig,
  sendPush,
  type ApnsEnv,
  type ApnsPushType,
  type ApnsResult,
} from "@/lib/apns";
import { loadFcmConfig, sendFcmPush, type FcmResult } from "@/lib/fcm";

export const runtime = "nodejs";

const APNS_TOKEN_RE = /^[0-9a-fA-F]{1,200}$/;
const FCM_TOKEN_RE = /^[A-Za-z0-9_:-]{1,4096}$/;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_BLOB_CHARS = 8 * 1024;
const SERVER_ID_RE = /^[A-Za-z0-9-]{1,64}$/;

const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;

const rateLog = new Map<string, number[]>();

function rateLimited(token: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;

  for (const [key, hits] of rateLog) {
    const kept = hits.filter((t) => t > cutoff);
    if (kept.length === 0) rateLog.delete(key);
    else rateLog.set(key, kept);
  }

  const hits = rateLog.get(token) ?? [];
  if (hits.length >= RATE_LIMIT_MAX) return true;
  hits.push(now);
  rateLog.set(token, hits);
  return false;
}

function isValidCollapseId(id: unknown): id is string {
  return typeof id === "string" && /^[\x21-\x7e]{1,64}$/.test(id);
}

function isUnixSeconds(value: unknown): value is number | undefined {
  return (
    value === undefined ||
    (typeof value === "number" && Number.isInteger(value) && value > 0)
  );
}

function isValidBlob(blob: unknown): blob is string {
  return (
    typeof blob === "string" &&
    blob.length > 0 &&
    blob.length <= MAX_BLOB_CHARS &&
    BASE64_RE.test(blob)
  );
}

function badRequest(): Response {
  return Response.json({ ok: false, reason: "bad request" }, { status: 400 });
}

function notConfigured(): Response {
  return Response.json(
    { ok: false, reason: "relay not configured" },
    { status: 503 },
  );
}

function tooMany(): Response {
  return Response.json({ ok: false, reason: "rate limited" }, { status: 429 });
}

// The desktop clears a device's token on a 410, so a dead install stops
// generating traffic.
function unregistered(): Response {
  return Response.json(
    { ok: false, status: 410, reason: "Unregistered" },
    { status: 410 },
  );
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest();
  }

  if (!body || typeof body !== "object") return badRequest();
  const {
    platform,
    token,
    env,
    blob,
    type,
    collapseId,
    event,
    urgent,
    dismissAt,
    staleAt,
    serverId,
  } = body as Record<string, unknown>;

  if (platform !== undefined && platform !== "apns" && platform !== "fcm") {
    return badRequest();
  }
  const fcm = platform === "fcm";
  const tokenRe = fcm ? FCM_TOKEN_RE : APNS_TOKEN_RE;
  if (typeof token !== "string" || !tokenRe.test(token)) return badRequest();
  if (!fcm && env !== "production" && env !== "sandbox") return badRequest();
  if (!isValidBlob(blob)) return badRequest();
  if (
    type !== undefined &&
    type !== "alert" &&
    type !== "background" &&
    type !== "liveactivity"
  ) {
    return badRequest();
  }
  const pushType: ApnsPushType =
    type === "background" || type === "liveactivity" ? type : "alert";
  if (collapseId !== undefined && !isValidCollapseId(collapseId)) {
    return badRequest();
  }
  const collapse = typeof collapseId === "string" ? collapseId : undefined;

  if (pushType === "liveactivity") {
    const live = parseLiveUpdate(event, urgent, dismissAt, staleAt, serverId);
    if (!live || (fcm && live.event === "start")) return badRequest();
    return fcm
      ? relayToFcm(token, blob, pushType, undefined, live)
      : relayLiveToApns(env as ApnsEnv, token, blob, live);
  }

  return fcm
    ? relayToFcm(token, blob, pushType, collapse)
    : relayToApns(env as ApnsEnv, token, blob, pushType, collapse);
}

// One update of the agents a phone shows live: an iPhone's Live Activity (whose
// own token this is) or an Android phone's ongoing notification. `end` closes
// it, staying up until `dismissAt` (unix seconds) at the latest; `urgent` asks
// for immediate delivery, which APNs budgets more tightly than the rest.
// `start` begins an iPhone's Live Activity through its push-to-start token, for
// the Mac `serverId` names. Past `staleAt` (unix seconds) with nothing newer, the
// iPhone says it's out of date.
interface LiveUpdate {
  event: "update" | "end" | "start";
  urgent: boolean;
  dismissAt?: number;
  staleAt?: number;
  serverId?: string;
}

function parseLiveUpdate(
  event: unknown,
  urgent: unknown,
  dismissAt: unknown,
  staleAt: unknown,
  serverId: unknown,
): LiveUpdate | null {
  if (
    event !== undefined &&
    event !== "update" &&
    event !== "end" &&
    event !== "start"
  ) {
    return null;
  }
  if (!isUnixSeconds(dismissAt) || !isUnixSeconds(staleAt)) return null;
  if (event === "start") {
    if (typeof serverId !== "string" || !SERVER_ID_RE.test(serverId)) return null;
    return { event, urgent: urgent !== false, staleAt, serverId };
  }
  if (urgent !== undefined && typeof urgent !== "boolean") return null;
  return {
    event: event === "end" ? "end" : "update",
    urgent: urgent !== false,
    dismissAt,
    staleAt,
  };
}

async function relayLiveToApns(
  env: ApnsEnv,
  token: string,
  blob: string,
  live: LiveUpdate,
): Promise<Response> {
  const config = loadApnsConfig();
  if (!config) return notConfigured();
  if (rateLimited(token)) return tooMany();

  // The content state stays sealed: the phone's widget opens `blob` itself. A
  // start names only the Mac's id, and its alert says nothing more.
  const payload = JSON.stringify({
    aps: {
      timestamp: Math.floor(Date.now() / 1000),
      event: live.event,
      "content-state": { blob },
      ...(live.event === "end" && live.dismissAt
        ? { "dismissal-date": live.dismissAt }
        : {}),
      ...(live.event !== "end" && live.staleAt ? { "stale-date": live.staleAt } : {}),
      ...(live.event === "start"
        ? {
            "attributes-type": "AgentActivityAttributes",
            attributes: { serverId: live.serverId, macName: "" },
            alert: { title: "lpm", body: "Agents at work" },
          }
        : {}),
    },
  });

  const result = await sendPush(
    env,
    token,
    payload,
    config,
    "liveactivity",
    undefined,
    live.urgent,
  );
  return apnsResponse(result);
}

async function relayToApns(
  env: ApnsEnv,
  token: string,
  blob: string,
  pushType: ApnsPushType,
  collapseId: string | undefined,
): Promise<Response> {
  const config = loadApnsConfig();
  if (!config) return notConfigured();
  if (rateLimited(token)) return tooMany();

  const payload = JSON.stringify(
    pushType === "background"
      ? { aps: { "content-available": 1 }, blob }
      : {
          aps: {
            alert: { title: "lpm", body: "Activity in lpm" },
            sound: "default",
            "mutable-content": 1,
          },
          blob,
        },
  );

  const result = await sendPush(
    env,
    token,
    payload,
    config,
    pushType,
    collapseId,
  );
  return apnsResponse(result);
}

function apnsResponse(result: ApnsResult | null): Response {
  if (!result) {
    return Response.json(
      { ok: false, reason: "apns unreachable" },
      { status: 502 },
    );
  }

  if (result.status === 200) {
    return Response.json({ ok: true });
  }

  if (
    result.status === 410 ||
    (result.status === 400 && result.reason === "BadDeviceToken")
  ) {
    return unregistered();
  }

  return Response.json(
    { ok: false, status: result.status, reason: result.reason },
    { status: 502 },
  );
}

// FCM reports an uninstalled app or a rotated-out token as UNREGISTERED (404),
// and a token that was never valid as INVALID_ARGUMENT naming the token.
function fcmTokenDead(result: FcmResult): boolean {
  if (result.status === 404 || result.reason === "UNREGISTERED") return true;
  return (
    result.status === 400 &&
    result.reason === "INVALID_ARGUMENT" &&
    /registration token/i.test(result.message ?? "")
  );
}

async function relayToFcm(
  token: string,
  blob: string,
  pushType: ApnsPushType,
  collapseId: string | undefined,
  live?: LiveUpdate,
): Promise<Response> {
  const config = loadFcmConfig();
  if (!config) return notConfigured();
  if (rateLimited(token)) return tooMany();

  const result = await sendFcmPush(
    token,
    blob,
    config,
    pushType,
    collapseId,
    live ? { event: live.event } : {},
    live?.urgent,
  );
  if (!result) {
    return Response.json(
      { ok: false, reason: "fcm unreachable" },
      { status: 502 },
    );
  }

  if (result.status === 200) {
    return Response.json({ ok: true });
  }

  if (fcmTokenDead(result)) return unregistered();

  return Response.json(
    { ok: false, status: result.status, reason: result.reason },
    { status: 502 },
  );
}
