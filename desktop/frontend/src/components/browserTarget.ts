const PORT = String.raw`(?::\d{1,5})?(?=[/?#]|$)`;
const NAME = new RegExp(String.raw`^(?:[^\s/?#:@[\]]+\.)?localhost${PORT}`, "i");
const IPV4 = new RegExp(String.raw`^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})${PORT}`);
const IPV6 = new RegExp(String.raw`^\[[0-9a-f:.]+\]${PORT}`, "i");
const PORT_ALONE = /^:\d{1,5}(?=[/?#]|$)/;

function isIp(v: string): boolean {
  const v4 = IPV4.exec(v);
  if (v4) return v4.slice(1).every((octet) => Number(octet) <= 255);
  const v6 = IPV6.exec(v);
  return !!v6 && isAddress(`http://${v6[0].slice(0, v6[0].indexOf("]") + 1)}`);
}

export const searchTarget = (words: string) =>
  "https://www.google.com/search?q=" + encodeURIComponent(words.trim());

// Precedence: explicit scheme → a port alone (localhost) → localhost, a
// .localhost name or an IP address (http) → domain-shaped (https) → Google search.
export function toTarget(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v) || v.startsWith("about:")) return v;
  if (PORT_ALONE.test(v)) return "http://localhost" + v;
  if (NAME.test(v) || isIp(v)) return "http://" + v;
  if (!/\s/.test(v) && /^[^\s/]+\.[a-z]{2,}([:/?#]|$)/i.test(v)) return "https://" + v;
  return searchTarget(v);
}

export function isAddress(target: string): boolean {
  try {
    new URL(target);
    return true;
  } catch {
    return false;
  }
}
