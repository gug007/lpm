// Authenticator codes for the demo, as lpm makes them (logins/totp.rs), so the
// one it shows for a real setup key is right.
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const PERIOD = 30;

function bytesOf(secret: string): Uint8Array<ArrayBuffer> {
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const letter of secret) {
    buffer = ((buffer << 5) | ALPHABET.indexOf(letter)) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

export async function codeAt(secret: string, seconds: number): Promise<string> {
  const counter = new DataView(new ArrayBuffer(8));
  counter.setUint32(4, Math.floor(seconds / PERIOD));
  const key = await crypto.subtle.importKey("raw", bytesOf(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = new DataView(await crypto.subtle.sign("HMAC", key, counter.buffer));
  const at = mac.getUint8(mac.byteLength - 1) & 0x0f;
  return String((mac.getUint32(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export const secondsLeft = (seconds: number): number => PERIOD - (Math.floor(seconds) % PERIOD);
