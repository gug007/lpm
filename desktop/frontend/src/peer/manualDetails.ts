// What someone types to connect without an invite: the address, port and pairing
// code the other machine shows as "0D8B-B028 · 192.168.1.40:8766".
export interface ManualDetails {
  address: string;
  port: string;
  code: string;
}

export const DEFAULT_PORT = 8766;

const CODE_IN_FRONT = /^(?:.*:\s+)?([0-9a-z]{4}-[0-9a-z]{4})(?:\s*[·•|,;]\s*|\s+)(\S.*)$/i;
// One colon only: an IPv6 address has more, and none of its parts is a port.
const HOST_PORT = /^([^\s:[\]]+)\s*:\s*([^\s:/]*)$/;
const BRACKETED = /^\[([^\s[\]]+)\]\s*(?::\s*([^\s:/]*))?$/;

const isPort = (text: string) => /^\d{1,5}$/.test(text) && Number(text) >= 1 && Number(text) <= 65535;

function hostAndPort(text: string): { host: string; port: string } | null {
  const [, host, port = ""] = HOST_PORT.exec(text) ?? BRACKETED.exec(text) ?? [];
  return host ? { host, port } : null;
}

// Each detail in its own field, however they were typed. A port that can't be one
// stays in the address, for `detailsProblem` to point at.
export function sortDetails({ address, port, code }: ManualDetails): ManualDetails {
  const shown = CODE_IN_FRONT.exec(address.trim()) ?? CODE_IN_FRONT.exec(code.trim());
  const text = (shown ? shown[2] : address).trim();
  const own = { port: port.trim(), code: (shown ? shown[1] : code).trim() };
  const split = hostAndPort(text);
  if (!split || (split.port && !isPort(split.port))) return { address: text, ...own };
  return { address: split.host, port: split.port || own.port, code: own.code };
}

// Why sorted details can't be tried, or null when they can.
export function detailsProblem({ address, port }: ManualDetails): string | null {
  const bad = hostAndPort(address)?.port || (port && !isPort(port) ? port : "");
  return bad ? `"${bad}" isn't a port. Use a number from 1 to 65535.` : null;
}

export function portNumber({ port }: ManualDetails): number {
  return Number(port) || DEFAULT_PORT;
}
