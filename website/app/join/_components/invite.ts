// A link from lpm's Share tab dialog: lpm.cx/join#<invite>. The invite stays in
// the fragment, which the browser never sends to this site, and goes on to the
// lpm app as lpm://join?i=<invite>; the app asks before it joins, and the host
// lets each person in. An invite that names the share relay also opens in the
// relay's own page, for joining from a browser.
const PAYLOAD = /^[A-Za-z0-9_-]+$/;
// Only lpm's relay gets a button, so a crafted invite can't use this page to send
// people somewhere else.
const RELAYS = ["https://lpm-share-relay.lpm-share-relay.workers.dev"];
// As much of a name as the app shows.
const MAX_SHOWN = 64;
// Control characters, and those that turn the direction of the text around them.
const UNSHOWN = /[\p{Cc}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

interface Invite {
  v?: unknown;
  h?: unknown;
  p?: unknown;
  s?: unknown;
  f?: unknown;
  u?: unknown;
  r?: unknown;
  k?: unknown;
  n?: unknown;
  l?: unknown;
  j?: unknown;
}

function decode(payload: string): Invite | null {
  try {
    const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const json = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0))),
    );
    return json?.v === 1 && !!json.s ? json : null;
  } catch {
    return null;
  }
}

// lpm joins from the host's own addresses. The QR code in lpm's Share dialog
// leaves them out, so its link only opens in the browser.
export function lpmLink(payload: string): string {
  const invite = decode(payload);
  const direct = !!invite && Array.isArray(invite.h) && invite.h.length > 0 && !!invite.p && !!invite.f;
  return direct ? `lpm://join?i=${payload}` : "";
}

export function browserLink(payload: string): string {
  const invite = decode(payload);
  const relay = typeof invite?.u === "string" && RELAYS.includes(invite.u) ? invite.u : "";
  return relay && typeof invite?.r === "string" && typeof invite?.k === "string" ? `${relay}/#${payload}` : "";
}

export function readInvite(): string {
  const payload = window.location.hash.slice(1);
  return PAYLOAD.test(payload) && (lpmLink(payload) || browserLink(payload)) ? payload : "";
}

export type InviteNames = { tab: string; project: string; computer: string };

function shown(value: unknown): string {
  if (typeof value !== "string") return "";
  return Array.from(value.replace(UNSHOWN, "")).slice(0, MAX_SHOWN).join("").trim();
}

// What the invite says it opens. They are whatever its maker wrote, so they are
// only ever shown as text, and never reach analytics.
export function inviteNames(payload: string): InviteNames | null {
  const invite = decode(payload);
  const names = { tab: shown(invite?.l), project: shown(invite?.j), computer: shown(invite?.n) };
  return names.tab || names.project || names.computer ? names : null;
}
