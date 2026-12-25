const LOOPBACK_HOST = /^(localhost|.+\.localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1?\])$/;

/** The port of an address on this computer, or null for any other address. */
export function loopbackPort(url: string): number | null {
  try {
    const { protocol, hostname, port } = new URL(url);
    if (!/^https?:$/.test(protocol) || !LOOPBACK_HOST.test(hostname)) return null;
    return Number(port) || (protocol === "https:" ? 443 : 80);
  } catch {
    return null;
  }
}
