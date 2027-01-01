// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { skippedSkillsText } from "../../peer/usePeerSync";
import type { SyncItem } from "../../peer/syncItems";
import { SyncPreviewModal } from "./SyncPreviewModal";

const mocks = vi.hoisted(() => ({ PeerSyncRun: vi.fn(), PeerSetAutoSync: vi.fn() }));
vi.mock("../../../bridge/commands", () => mocks);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item = (over: Partial<SyncItem>): SyncItem => ({
  kind: "skill",
  name: "deploy",
  direction: "toRemote",
  localMtime: 1,
  remoteMtime: 0,
  ...over,
});

let container: HTMLDivElement;
let root: Root;

function show(items: SyncItem[], over: { keeps?: boolean; inStep?: boolean } = {}) {
  act(() =>
    root.render(
      <SyncPreviewModal open peerName="Studio" slug="abcd1234" items={items} onClose={() => {}} onSynced={() => {}} {...over} />,
    ),
  );
}

describe("SyncPreviewModal", () => {
  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("lists skills in a group of their own, by the name that runs them", () => {
    show([item({}), item({ name: "old", deleted: true })]);
    const text = document.body.textContent ?? "";
    expect(text).toContain("Skills");
    expect(text).toContain("/deploy");
    expect(text).toContain("/old");
    expect(document.querySelector('[title*="This skill was deleted"]')).not.toBeNull();
  });

  it("shows a skill kept out of Git with its project, apart from global skills", () => {
    show([item({ name: "web/lint", kind: "kept-skill" }), item({ name: "api/old", kind: "kept-skill", deleted: true })]);
    const text = document.body.textContent ?? "";
    expect(text).toContain("Skills kept out of Git");
    expect(text).toContain("/lint in web");
    expect(text).toContain("/old in api");
    expect(document.querySelector('[title*="This skill was deleted"]')).not.toBeNull();
  });

  it("says when each side that has an item last changed it", () => {
    const ago = (minutes: number) => Date.now() - minutes * 60_000;
    show([
      item({ kind: "project", name: "web", direction: "toLocal", localMtime: ago(180), remoteMtime: ago(12) }),
      item({ name: "notes", localMtime: ago(120) }),
      item({ kind: "project", name: "old", direction: "toLocal", deleted: true, localMtime: ago(300), remoteMtime: 0 }),
    ]);
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/Studio12m agoThis \w+3h ago/);
    expect(text).toMatch(/\/notesThis \w+2h agoStudio/);
    expect(text).toMatch(/Will be removed from this \w+· deleted on Studio/);
    const removal = document.querySelector('[title*="was deleted on Studio"]')!.getAttribute("title");
    expect(removal).toMatch(/removes it from this \w+ too, where it last changed 5h ago \(.+\)\. A backup is kept\.$/);
    const year = String(new Date(ago(12)).getFullYear());
    expect([...document.querySelectorAll("[title]")].filter((el) => el.textContent === "12m ago")[0].getAttribute("title")).toContain(year);
  });

  const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
  const button = (name: RegExp) =>
    [...document.querySelectorAll("button")].find((b) => name.test(b.textContent ?? ""))!;

  it("leaves out the unticked items, and has nothing to sync with none ticked", async () => {
    mocks.PeerSyncRun.mockResolvedValue({ applied: 0, pushed: 1, errors: [] });
    const items = [item({}), item({ name: "old", deleted: true })];
    show(items);
    expect(boxes().map((box) => box.checked)).toEqual([true, true]);
    act(() => boxes()[0].click());
    act(() => boxes()[1].click());
    expect(button(/^Sync/).textContent).toBe("Sync 0 items");
    expect(button(/^Sync/).disabled).toBe(true);
    act(() => boxes()[0].click());
    expect(document.body.textContent).toContain("Left out");
    await act(async () => button(/^Sync 1 item$/).click());
    expect(mocks.PeerSyncRun).toHaveBeenCalledWith("abcd1234", [items[1]]);
  });

  it("names where it was deleted the other way round, and counts removals apart", () => {
    show([item({}), item({ name: "old", deleted: true, remoteMtime: 1 })]);
    expect(document.body.textContent).toMatch(/Will be removed from Studio· deleted on this \w+/);
    const main = () => button(/^(Sync \d|Remove \d)/).textContent;
    expect(main()).toBe("Sync 1, remove 1");
    act(() => boxes()[0].click());
    expect(main()).toBe("Remove 1");
    act(() => boxes()[0].click());
    act(() => boxes()[1].click());
    expect(main()).toBe("Sync 1 item");
  });

  it("takes everything where the two sync by themselves", () => {
    show([item({})], { keeps: true });
    expect(boxes()).toHaveLength(0);
    show([item({})], { inStep: true });
    expect(boxes()).toHaveLength(0);
  });

  it("names the skills that stay on one computer", () => {
    expect(skippedSkillsText(undefined)).toBeNull();
    expect(skippedSkillsText([])).toBeNull();
    expect(skippedSkillsText(["lint"])).toMatch(/^\/lint: a different skill has that name/);
    expect(skippedSkillsText(["lint", "ship"])).toMatch(/^\/lint, \/ship: different skills have those names/);
  });
});
