// PDF.js 6 expects Safari 18, and even its legacy build no longer brings these two,
// which the WebKit of macOS versions before 14.4 lacks.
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

export {};
