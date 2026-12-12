import { describe, expect, it } from "vitest";
import { editedImages, todoEditable, todoFromEditable, todoTitle, todoTitleParts } from "./todoImages";

const shot = "/var/folders/T/TemporaryItems/Screenshot 2026-12-12 at 22.08.png";
const quotedShot = `"${shot}"`;
const clip = "/var/folders/T/clipboard-h1.png";

describe("todoTitle", () => {
  it("names each image in the title the way its chip reads", () => {
    expect(todoTitle(`Reopen closed tabs with ⌘⇧T ${quotedShot}\nmore`)).toBe("Reopen closed tabs with ⌘⇧T Image 1");
    expect(todoTitle(`${clip} ${quotedShot} why?`)).toBe("Image 1 Image 2 why?");
  });

  it("leaves words, relative paths and other files as written", () => {
    expect(todoTitle("Add retries to the webhook\n\nRetry 3 times.")).toBe("Add retries to the webhook");
    expect(todoTitle('Fix docs/logo.png and "/tmp/notes.txt" now')).toBe('Fix docs/logo.png and "/tmp/notes.txt" now');
  });

  it("splits the title into words and images", () => {
    expect(todoTitleParts(`See ${clip}`)).toEqual([
      { text: "See ", image: null, index: 0 },
      { text: clip, image: clip, index: 1 },
    ]);
  });
});

describe("todoEditable", () => {
  const text = `${clip} What's off here?\nCompare with ${quotedShot}`;

  it("turns each image into a chip and back, as it was", () => {
    const value = todoEditable(text);
    expect(value.text).toBe("[Image #1] What's off here?\nCompare with [Image #2]");
    expect(value.images).toEqual([
      { token: 1, path: clip },
      { token: 2, path: shot },
    ]);
    expect(todoFromEditable(value)).toBe(text);
  });

  it("keeps a chip added next to a word a word of its own", () => {
    const value = { text: "Match this[Image #3]please", images: [{ token: 3, path: clip }], pending: false };
    expect(todoFromEditable(value)).toBe(`Match this ${clip} please`);
  });

  it("lists the images the edited text still holds, in order", () => {
    const value = todoEditable(text);
    expect(editedImages({ ...value, text: "Compare with [Image #2]" })).toEqual([shot]);
    expect(editedImages(value)).toEqual([clip, shot]);
  });
});
