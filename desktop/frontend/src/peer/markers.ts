// Round-trippable, pattern-parseable identifiers for projects/terminals/roots
// that belong to a paired peer. A peer's `slug` is 8 lowercase hex chars,
// assigned at pairing. No registry lookup is needed to route: the marker is
// self-describing.
//
//   name / terminal id : peer-{slug}-{raw}
//   project root        : /@peer-{slug}{hostAbsolutePath}   (host path starts with /)
//   home-relative path  : /@peer-{slug}~/{rest}             (the host expands ~)
//   Windows host root   : /@peer-{slug}C:\{rest}            (also C:/…, \\server\share\…)
//
// A root stays a valid absolute-looking path (starts with /) so string ops and
// display don't break; path.ts gives a Windows host's root Windows rules after
// its marker. Both forms are Tauri-event-name safe.

// What one base64 JSON frame can carry over the peer WebSocket (tungstenite's
// ~16 MiB default max frame): 8 MB of raw bytes, whose base64 (~10.7 MB) plus
// envelope stays comfortably under it and finishes well within the client's
// invoke deadline.
//
// This bounds only the single-frame paths — a pasted image blob, the thumbnail
// read that seeds an image chip, and the fallback for a host too old to stream.
// A file attached by path is sent in chunks by Rust and is not capped here.
export const PEER_UPLOAD_MAX_BYTES = 8 * 1024 * 1024;

const SLUG = "[0-9a-f]{8}";
// How a Windows host writes an absolute path: `C:\…`, `C:/…` or `\\server\…`.
const WIN_HOST_PATH = String.raw`[A-Za-z]:[\\/]|\\\\`;
const NAME_RE = new RegExp(`^peer-(${SLUG})-([\\s\\S]*)$`);
const ROOT_RE = new RegExp(`^/@peer-(${SLUG})((?:/|~/|${WIN_HOST_PATH})[\\s\\S]*)$`);
const WIN_HOST_PATH_RE = new RegExp(`^(?:${WIN_HOST_PATH})`);
const WIN_ROOT_MARKER_RE = new RegExp(`^/@peer-${SLUG}(?=${WIN_HOST_PATH})`);

export interface PeerMarker {
  slug: string;
  // The host-native identifier with the marker stripped: a raw project/terminal
  // name for the name form, or the host absolute path for the root form.
  raw: string;
  kind: "name" | "root";
}

export function parsePeerMarker(value: unknown): PeerMarker | null {
  if (typeof value !== "string") return null;
  const nameMatch = NAME_RE.exec(value);
  if (nameMatch) return { slug: nameMatch[1], raw: nameMatch[2], kind: "name" };
  const rootMatch = ROOT_RE.exec(value);
  if (rootMatch) return { slug: rootMatch[1], raw: rootMatch[2], kind: "root" };
  return null;
}

export function isPeerName(value: unknown): boolean {
  return typeof value === "string" && NAME_RE.test(value);
}

export function isPeerRoot(value: unknown): boolean {
  return typeof value === "string" && ROOT_RE.test(value);
}

// True for any marked identifier (name or root form).
export function isPeerMarked(value: unknown): boolean {
  return parsePeerMarker(value) !== null;
}

export function peerSlugOf(value: unknown): string | null {
  return parsePeerMarker(value)?.slug ?? null;
}

/** The computer a project or tab is on: a paired one's slug, "" for this one. */
export function machineOf(value: unknown): string {
  return peerSlugOf(value) ?? "";
}

export function prefixName(slug: string, raw: string): string {
  return `peer-${slug}-${raw}`;
}

export function prefixRoot(slug: string, hostPath: string): string {
  return `/@peer-${slug}${hostPath}`;
}

// A bare host path written the Windows way, whichever machine reads it.
export function isWindowsHostPath(path: string): boolean {
  return WIN_HOST_PATH_RE.test(path);
}

// The marker in front of a path on a Windows host; "" for any other value.
export function windowsRootMarker(value: string): string {
  return WIN_ROOT_MARKER_RE.exec(value)?.[0] ?? "";
}

// The host-native identifier for a marked value; returns the value unchanged
// when it isn't marked.
export function stripMarker(value: string): string {
  return parsePeerMarker(value)?.raw ?? value;
}

// The raw project/terminal name for a marked name; the value unchanged
// otherwise. Used for display of remote rows.
export function peerRawName(value: string): string {
  const marker = parsePeerMarker(value);
  return marker && marker.kind === "name" ? marker.raw : value;
}
