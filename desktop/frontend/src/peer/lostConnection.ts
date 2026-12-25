export type LostConnection = "away" | "unpaired" | "timedOut";

// How a request to a connected computer says there was nobody to answer it: the
// words of peerclient.rs, and the note gitfollow.rs makes of them.
const SAID: [LostConnection, RegExp][] = [
  ["timedOut", /peer request timed out/i],
  ["away", /peer (not connected|disconnected|turned off)|^that \w+ is not connected$/i],
  ["unpaired", /peer removed|unknown peer/i],
];

export function lostConnection(raw: string): LostConnection | null {
  return SAID.find(([, words]) => words.test(raw))?.[0] ?? null;
}
