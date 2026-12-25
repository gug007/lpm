// The sentences the row says whole, in the few words a narrow line has room for.
const SHORT: [RegExp, string][] = [
  [/didn't answer\./, "Not responding"],
  [/^refused the connection/i, "lpm isn't answering"],
  [/turned the connection away/, "SSH isn't answering"],
  [/^can't be reached/i, "Can't be reached"],
  [/doesn't resolve|can't find a server called/, "Address not found"],
  [/^the connection dropped/i, "Connection dropped"],
  [/only accepts SSH keys|SSH refused the key/, "SSH refused the key"],
];

// Anything else is cut where its first sentence or clause ends, so what is left
// still reads as one.
export function shortStatus(text: string): string {
  return SHORT.find(([sign]) => sign.test(text))?.[1] ?? text.split(/[.!?]\s|\s—\s/)[0];
}
