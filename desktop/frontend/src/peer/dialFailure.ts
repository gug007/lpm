export type DialFailure = "silent" | "refused" | "offNetwork" | "unresolved";

// What each failure looks like in the socket's words or error number on macOS,
// Linux and Windows.
const SIGNS: [DialFailure, RegExp][] = [
  [
    "silent",
    /timed out|timeout|host is down|did not properly respond|os error (60|110|10060)\b/,
  ],
  ["refused", /connection refused|actively refused|os error (61|111|10061)\b/],
  [
    "offNetwork",
    /no route to host|network is unreachable|os error (51|65|113)\b/,
  ],
  [
    "unresolved",
    /nodename nor servname|name or service not known|failed to lookup/,
  ],
];

// Why a dial to another machine failed; null when it's none of these.
export function dialFailure(raw: string): DialFailure | null {
  const s = raw.toLowerCase();
  return SIGNS.find(([, sign]) => sign.test(s))?.[0] ?? null;
}
