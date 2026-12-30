import { expect, it } from "vitest";
import { mayBeText, READ_MAX_BYTES, textOf } from "./noteText";

const bytes = (text: string) => new TextEncoder().encode(text);

it("reads what is text, whatever the file calls itself", () => {
  expect(textOf(bytes("PORT=3000\nNAME=Zoë\n"))).toBe("PORT=3000\nNAME=Zoë\n");
  expect(textOf(bytes(""))).toBe("");
  expect(textOf(new Uint8Array([0xff, 0xfe, 0x41, 0x00]))).toBe("A");
});

it("leaves anything else to be saved", () => {
  expect(textOf(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00]))).toBeNull();
  expect(textOf(new Uint8Array([0xc3, 0x28]))).toBeNull();
});

it("doesn't read a file that is too large or never text", () => {
  expect(mayBeText({ size: READ_MAX_BYTES, mimeType: "application/octet-stream" })).toBe(true);
  expect(mayBeText({ size: READ_MAX_BYTES + 1, mimeType: "text/plain" })).toBe(false);
  expect(mayBeText({ size: 10, mimeType: "application/pdf" })).toBe(false);
  expect(mayBeText({ size: 10, mimeType: "application/json" })).toBe(true);
  expect(mayBeText({ size: 10 })).toBe(true);
});
