import { expect, it } from "vitest";
import { headImages } from "./headImages";

const files = [
  { path: "logo.png", status: "modified" },
  { path: "mark.svg", status: "modified" },
  { path: "app.ts", status: "modified" },
  { path: "new.png", status: "renamed", oldPath: "old.png" },
];

it("shows a changed picture in the Diff view, and leaves the File view to it alone", () => {
  expect(headImages("/p", files, "logo.png", "diff")).toMatchObject({ path: "logo.png", status: "modified", review: { root: "/p", mode: "working" } });
  expect(headImages("/p", files, "logo.png", "source")).toBeNull();
  expect(headImages("/p", files, "new.png", "diff")?.oldPath).toBe("old.png");
});

it("keeps an SVG's Diff as text, next to its Picture", () => {
  expect(headImages("/p", files, "mark.svg", "diff")).toBeNull();
  expect(headImages("/p", files, "mark.svg", "picture")?.path).toBe("mark.svg");
});

it("leaves everything else alone", () => {
  expect(headImages("/p", files, "app.ts", "diff")).toBeNull();
  expect(headImages("/p", files, "gone.png", "diff")).toBeNull();
  expect(headImages("/p", files, null, "diff")).toBeNull();
});
