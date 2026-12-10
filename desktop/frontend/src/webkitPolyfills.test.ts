import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const withResolvers = Promise.withResolvers;
const transfer = ArrayBuffer.prototype.transferToFixedLength;
const bytes = Response.prototype.bytes;

describe("on a WebKit older than PDF.js and Shiki expect", () => {
  beforeEach(async () => {
    Reflect.deleteProperty(Promise, "withResolvers");
    Reflect.deleteProperty(ArrayBuffer.prototype, "transferToFixedLength");
    Reflect.deleteProperty(Response.prototype, "bytes");
    vi.resetModules();
    await import("./webkitPolyfills");
  });

  afterEach(() => {
    Promise.withResolvers = withResolvers;
    ArrayBuffer.prototype.transferToFixedLength = transfer;
    Response.prototype.bytes = bytes;
  });

  it("settles a promise from outside it", async () => {
    const kept = Promise.withResolvers<number>();
    kept.resolve(7);
    await expect(kept.promise).resolves.toBe(7);

    const broken = Promise.withResolvers<number>();
    broken.reject(new Error("no"));
    await expect(broken.promise).rejects.toThrow("no");
  });

  it("copies a buffer to the length asked for", () => {
    const { buffer } = new Uint8Array([1, 2, 3, 4]);
    expect([...new Uint8Array(buffer.transferToFixedLength(2))]).toEqual([1, 2]);
    expect([...new Uint8Array(buffer.transferToFixedLength(6))]).toEqual([1, 2, 3, 4, 0, 0]);
    expect([...new Uint8Array(buffer.transferToFixedLength())]).toEqual([1, 2, 3, 4]);
  });

  it("reads a body as bytes", async () => {
    const read = await new Response(new Uint8Array([1, 2, 3])).bytes();
    expect(read).toBeInstanceOf(Uint8Array);
    expect([...read]).toEqual([1, 2, 3]);
  });
});

it("leaves a WebKit that has them alone", async () => {
  vi.resetModules();
  await import("./webkitPolyfills");
  expect(Promise.withResolvers).toBe(withResolvers);
  expect(ArrayBuffer.prototype.transferToFixedLength).toBe(transfer);
  expect(Response.prototype.bytes).toBe(bytes);
});
