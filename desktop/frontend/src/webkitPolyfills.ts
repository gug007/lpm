// PDF.js 6 and Shiki expect Safari 18, and even PDF.js's legacy build no longer
// brings these, which older WebKit lacks: the first two before macOS 14.4,
// Response.bytes() (Shiki's wasm engine and PDF.js's font and CMap loads read
// with it) before Safari 18.
Promise.withResolvers ??= function withResolvers<T>() {
  let resolve!: PromiseWithResolvers<T>["resolve"];
  let reject!: PromiseWithResolvers<T>["reject"];
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

ArrayBuffer.prototype.transferToFixedLength ??= function transferToFixedLength(
  this: ArrayBuffer,
  newByteLength = this.byteLength,
) {
  const copy = new ArrayBuffer(newByteLength);
  new Uint8Array(copy).set(new Uint8Array(this, 0, Math.min(newByteLength, this.byteLength)));
  return copy;
};

Response.prototype.bytes ??= async function bytes(this: Response) {
  return new Uint8Array(await this.arrayBuffer());
};

export {};
