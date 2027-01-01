// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const part = (path: string, added: number, removed: number, head: string) =>
  [`diff --git a/${path} b/${path}`, head, `--- a/${path}`, `+++ b/${path}`, "@@ -1 +1 @@", ...Array(removed).fill("-old"), ...Array(added).fill("+new")].join("\n");
const PARTS: Record<string, string> = {
  "public/openapi.json": part("public/openapi.json", 268, 74, "index 1..2"),
  "src/new.ts": part("src/new.ts", 44, 0, "new file mode 100644"),
  "src/old.ts": part("src/old.ts", 0, 3, "deleted file mode 100644"),
};
const block = (heading: string, files: string[]) =>
  `${heading} (${files.length} files):\n\`\`\`diff\n${files.map((f) => PARTS[f]).join("\n")}\n\`\`\`\n`;

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("./InteractivePane", () => ({ captureInteractivePaneLog: () => "", captureLastCommand: () => null }));
vi.mock("../mentionGitCapture", async (original) => ({
  ...(await original<typeof import("../mentionGitCapture")>()),
  uncommittedDiff: async (_cwd: string, files: string[]) => capture("Uncommitted changes", files, files),
  branchDiffBlock: async (_cwd: string, files: string[]) => capture("Changes on this branch since main", files, PATHS),
}));

import { ComposerChipCard } from "./ComposerChipCard";
import { diffFiles, type Captured } from "./composerChips";

const PATHS = Object.keys(PARTS);
// The text goes no further than the first file, as a long diff's does.
const capture = (heading: string, files: string[], read: string[]) => ({
  text: block(heading, files.slice(0, 1)),
  files: read.flatMap((f) => diffFiles(PARTS[f])),
});

function Card({ start }: { start: Captured }) {
  const [chip, setChip] = useState(start);
  return (
    <ComposerChipCard
      text={chip.text}
      spec={chip.spec}
      anchor={new DOMRect(0, 0, 10, 10)}
      env={{ cwd: "/repo" } as never}
      onReplace={setChip}
      onShowAsText={() => {}}
      onRemove={() => {}}
      onClose={() => {}}
    />
  );
}

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const rows = () => [...document.querySelectorAll("[role=dialog] label")].map((el) => el.textContent);
const total = () => document.querySelector("[role=dialog] .ml-auto")?.textContent;
const ALL = ["Mpublic/openapi.json+268−74", "Asrc/new.ts+44", "Dsrc/old.ts−3"];

describe.each([
  ["Uncommitted changes", false],
  ["Changes on this branch since main", true],
])("the card of %s", (heading, branch) => {
  const start: Captured = {
    text: capture(heading, PATHS, PATHS).text,
    spec: { kind: "diff", label: "Changes", source: { files: PATHS, allFiles: PATHS, branch, fileLines: capture(heading, PATHS, PATHS).files } },
  };

  it("shows each file's status and lines, and keeps them for one left out", async () => {
    act(() => root.render(<Card start={start} />));
    expect(rows()).toEqual(ALL);
    expect(total()).toBe("+312−77");

    await act(async () => document.querySelector<HTMLInputElement>("[role=dialog] input")!.click());
    expect(rows()).toEqual(ALL);
    expect(total()).toBe("+44−3");

    await act(async () => document.querySelectorAll<HTMLInputElement>("[role=dialog] input")[1].click());
    expect(rows()).toEqual(ALL);
    expect(total()).toBe("−3");

    await act(async () => document.querySelector<HTMLInputElement>("[role=dialog] input")!.click());
    expect(rows()).toEqual(ALL);
    expect(total()).toBe("+268−77");
  });
});
