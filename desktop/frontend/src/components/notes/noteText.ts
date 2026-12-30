// Past this a file is saved rather than read here.
export const READ_MAX_BYTES = 1024 * 1024;

const NEVER_TEXT = /^(audio|video|font)\/|^application\/(pdf|zip|gzip|x-(tar|7z|rar|bzip|xz)|java-archive|vnd\.|msword|wasm)/;

/** Whether a click reads the file here first: small enough, and not of a kind
 *  that never holds text. An `.env` or a `Makefile` says nothing of its kind. */
export function mayBeText({ size, mimeType }: { size: number; mimeType?: string }): boolean {
  return size <= READ_MAX_BYTES && !NEVER_TEXT.test(mimeType ?? "");
}

/** The file's text, or null when its bytes aren't text. */
export function textOf(bytes: Uint8Array): string | null {
  const wide = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
  if (!wide && bytes.includes(0)) return null;
  try {
    const encoding = !wide ? "utf-8" : bytes[0] === 0xff ? "utf-16le" : "utf-16be";
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
