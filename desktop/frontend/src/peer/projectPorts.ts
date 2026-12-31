import { toast } from "../notifications/toast";
import { PeerPortForward, SetClipboardText } from "../../bridge/commands";
import { BrowserOpenURL } from "../../bridge/runtime";
import { loopbackPort } from "../loopback";
import { peerSlugOf } from "./markers";

const LOOPBACK_URL =
  /^(https?:\/\/)(localhost|[^\s/?#:@]+\.localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):(\d+)(.*)$/i;

// The paired machine's port behind each tunnel opened here, by "slug:local port".
const tunnelled = new Map<string, number>();

// The port on this Mac that reaches `port` on the paired machine `slug`, or on
// this Mac when null: a local port tunnelled to the machine (porttunnel.rs).
async function localPortOn(slug: string | null, port: number): Promise<number> {
  if (!slug) return port;
  const local = Number(await PeerPortForward(slug, port));
  tunnelled.set(`${slug}:${local}`, port);
  return local;
}

// The project's own port that `localPort` reaches on this Mac, or null for a
// tunnel this window didn't open.
export function projectPortBehind(projectName: string, localPort: number): number | null {
  const slug = peerSlugOf(projectName);
  return slug ? (tunnelled.get(`${slug}:${localPort}`) ?? null) : localPort;
}

/** A page's address as its project knows it: a connected computer's is seen
 *  through a tunnel, whose port is another one the next time. */
export function ownPageUrl(projectName: string, url: string): string {
  const port = loopbackPort(url);
  const own = port === null ? null : projectPortBehind(projectName, port);
  if (own === null || own === port) return url;
  const at = new URL(url);
  at.port = String(own);
  return at.href;
}

// The port on this Mac that reaches a project's `port`.
export async function projectLocalPort(projectName: string, port: number): Promise<number> {
  return localPortOn(peerSlugOf(projectName), port);
}

export async function projectPortUrl(projectName: string, port: number): Promise<string> {
  return `http://localhost:${await projectLocalPort(projectName, port)}`;
}

// Open `port` on machine `slug` (null: this Mac) in the default browser, saying
// why when it can't be reached.
export async function openPortOn(slug: string | null, port: number): Promise<void> {
  try {
    BrowserOpenURL(`http://localhost:${await localPortOn(slug, port)}`);
  } catch (err) {
    toast.error(`Couldn't open :${port}: ${err}`);
  }
}

// The address this Mac reaches `port` on machine `slug` at, on the clipboard.
export async function copyPortUrlOn(slug: string | null, port: number, scheme = "http"): Promise<void> {
  try {
    const url = `${scheme}://localhost:${await localPortOn(slug, port)}`;
    await SetClipboardText(url);
    toast.success(`Copied ${url}`);
  } catch (err) {
    toast.error(`Couldn't copy :${port}: ${err}`);
  }
}

export function openProjectPort(projectName: string, port: number): Promise<void> {
  return openPortOn(peerSlugOf(projectName), port);
}

export function copyProjectPortUrl(projectName: string, port: number, scheme?: string): Promise<void> {
  return copyPortUrlOn(peerSlugOf(projectName), port, scheme);
}

// An address typed into a project's browser: a paired machine's project means
// that machine's localhost. A tunnel's own address, as its page has, stays.
export async function projectAddress(projectName: string, url: string): Promise<string> {
  const m = LOOPBACK_URL.exec(url);
  if (!m || !peerSlugOf(projectName)) return url;
  const [, scheme, host, port, rest] = m;
  const name = /\.localhost$/i.test(host) ? host : "localhost";
  const here = projectPortBehind(projectName, Number(port)) !== null;
  return `${scheme}${name}:${here ? port : await projectLocalPort(projectName, Number(port))}${rest}`;
}

/** Opens an address a project's terminal printed in the default browser. */
export async function openPageOutside(projectName: string, url: string): Promise<void> {
  BrowserOpenURL(await projectAddress(projectName, url).catch(() => url));
}
