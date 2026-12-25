// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ComposerMemoryButton } from "./ComposerMemoryButton";
import type { MemorySessionInfo } from "../hooks/useMemorySessions";
import type { MentionItem } from "../mentions";

vi.mock("../store/shownProjects", () => ({
  useShownProjects: () => [
    { name: "web", label: "saas-app" },
    { name: "web-2", parentName: "web" },
    { name: "try-css-vars", parentName: "web" },
  ],
}));

const SESSIONS: MentionItem[] = [
  { kind: "memory", label: "auth-refactor", insert: "auth-refactor", detail: "Rework login" },
  { kind: "memory", label: "billing", insert: "billing", detail: "Stripe migration" },
];

const INFO = new Map<string, MemorySessionInfo>([
  ["auth-refactor", { title: "Rework login", updatedAt: Date.now(), preview: "" }],
  ["billing", { title: "Stripe migration", updatedAt: Date.now(), preview: "" }],
]);

const MANY: MentionItem[] = [
  ...SESSIONS,
  { kind: "memory", label: "search-ui", insert: "search-ui", detail: "Composer memory picker" },
  { kind: "memory", label: "ports", insert: "ports", detail: "Service port detection" },
];

let container: HTMLDivElement;
let root: Root;

function render(props: Partial<Parameters<typeof ComposerMemoryButton>[0]> = {}) {
  act(() => {
    root.render(
      <ComposerMemoryButton
        projectName="web-2"
        sessions={SESSIONS}
        infoById={INFO}
        onOpen={props.onOpen ?? vi.fn()}
        onPick={props.onPick ?? vi.fn()}
        onView={props.onView ?? vi.fn()}
        onRename={props.onRename ?? vi.fn()}
        onDelete={props.onDelete ?? vi.fn()}
        onDetach={props.onDetach ?? vi.fn()}
        {...props}
      />,
    );
  });
}

function click(el: Element) {
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

const trigger = () => container.querySelector("button[aria-label='Memory']")!;
const rows = () =>
  Array.from(document.querySelectorAll("body button")).filter((b) => !container.contains(b));
const search = () => document.querySelector<HTMLInputElement>("input[aria-label='Search sessions']");
const nameField = () =>
  document.querySelector<HTMLInputElement>("input[aria-label='Session name']")!;

// React tracks the input's value on the node, so setting it through the native
// setter is what makes onChange see the new text.
function setInput(input: HTMLInputElement, text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setValue.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const type = (text: string) => setInput(search()!, text);

function key(name: string) {
  act(() => {
    search()!.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("ComposerMemoryButton", () => {
  it("opens on click and lists the saved sessions", () => {
    const onOpen = vi.fn();
    render({ onOpen });
    expect(rows()).toHaveLength(0);

    click(trigger());

    expect(onOpen).toHaveBeenCalledTimes(1);
    const labels = rows().map((b) => b.textContent);
    expect(labels[0]).toContain("Remember this conversation");
    expect(labels.join(" ")).toContain("auth-refactor");
    expect(labels.join(" ")).toContain("Stripe migration");
  });

  it("picks a session and closes", () => {
    const onPick = vi.fn();
    render({ onPick });
    click(trigger());
    click(rows().find((b) => b.textContent?.includes("auth-refactor"))!);

    expect(onPick).toHaveBeenCalledWith(SESSIONS[0]);
    expect(rows()).toHaveLength(0);
  });

  it("opens a session in the Memory tab without inserting it", () => {
    const onView = vi.fn();
    const onPick = vi.fn();
    render({ onView, onPick });
    click(trigger());
    click(document.querySelector("button[aria-label='Open auth-refactor in Memory']")!);

    expect(onView).toHaveBeenCalledWith(SESSIONS[0]);
    expect(onPick).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(0);
  });

  it("leaves out the Open action where there is no Memory tab", () => {
    render({ onView: undefined });
    click(trigger());

    expect(document.querySelector("button[aria-label='Open auth-refactor in Memory']")).toBeNull();
    expect(document.querySelector("button[aria-label='Rename auth-refactor']")).not.toBeNull();
  });

  it("deletes only after the confirmation is accepted", () => {
    const onDelete = vi.fn();
    render({ onDelete });
    click(trigger());
    click(document.querySelector("button[aria-label='Delete auth-refactor']")!);

    expect(document.body.textContent).toContain("Delete session?");
    expect(document.body.textContent).toContain(
      "saas-app and try-css-vars share this memory, so it goes from them too.",
    );
    expect(onDelete).not.toHaveBeenCalled();

    click(rows().find((b) => b.textContent === "Delete")!);

    expect(onDelete).toHaveBeenCalledWith(SESSIONS[0]);
    expect(document.body.textContent).not.toContain("Delete session?");
    // The panel outlives the delete, so more rows can be cleared in one pass.
    expect(document.body.textContent).toContain("Continue a session");
  });

  it("keeps the session on cancel, and Escape closes the dialog before the panel", () => {
    const onDelete = vi.fn();
    render({ onDelete });
    click(trigger());
    click(document.querySelector("button[aria-label='Delete billing']")!);

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });

    expect(onDelete).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("Delete session?");
    expect(document.body.textContent).toContain("Continue a session");
  });

  it("renames a session to the slug the dialog normalized", () => {
    const onRename = vi.fn();
    render({ onRename });
    click(trigger());
    click(document.querySelector("button[aria-label='Rename auth-refactor']")!);

    setInput(nameField(), "Auth Refactor V2");
    click(rows().find((b) => b.textContent === "Rename")!);

    expect(onRename).toHaveBeenCalledWith(SESSIONS[0], "auth-refactor-v2");
    expect(document.body.textContent).not.toContain("Rename session");
  });

  it("refuses a name another session already has, and Escape closes the dialog first", () => {
    const onRename = vi.fn();
    render({ onRename });
    click(trigger());
    click(document.querySelector("button[aria-label='Rename auth-refactor']")!);

    setInput(nameField(), "billing");
    const save = rows().find((b) => b.textContent === "Rename") as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(document.body.textContent).toContain("already taken");

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onRename).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Continue a session");
  });

  it("keeps the plain list at three sessions and searches from four", () => {
    render({ sessions: MANY.slice(0, 3), infoById: new Map() });
    click(trigger());
    expect(search()).toBeNull();
    expect(document.body.textContent).toContain("Continue a session");

    click(trigger());
    render({ sessions: MANY, infoById: new Map() });
    click(trigger());
    expect(search()).not.toBeNull();
  });

  it("filters on id and title, and Enter picks the highlighted match", () => {
    const onPick = vi.fn();
    render({ sessions: MANY, infoById: new Map(), onPick });
    click(trigger());

    type("stripe");
    const labels = rows().map((b) => b.textContent ?? "");
    expect(labels.join(" ")).toContain("billing");
    expect(labels.join(" ")).not.toContain("auth-refactor");

    key("Enter");
    expect(onPick).toHaveBeenCalledWith(MANY[1]);
  });

  // The actions overlay the row rather than sitting inside its button, so the
  // pointer being on them still has to count as being on the row — otherwise
  // Enter takes a different session than the one lit up.
  it("follows the pointer onto a whole row, actions included", () => {
    const onPick = vi.fn();
    render({ sessions: MANY, infoById: new Map(), onPick });
    click(trigger());

    const row = document.querySelectorAll("body li")[2];
    act(() => {
      row
        .querySelector("button[aria-label^='Rename']")!
        .dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    });
    key("Enter");

    expect(onPick).toHaveBeenCalledWith(MANY[2]);
  });

  it("walks matches with the arrow keys", () => {
    const onPick = vi.fn();
    render({ sessions: MANY, infoById: new Map(), onPick });
    click(trigger());

    key("ArrowDown");
    key("Enter");
    expect(onPick).toHaveBeenCalledWith(MANY[1]);
  });

  it("reports an empty search, and Escape clears it before closing", () => {
    render({ sessions: MANY, infoById: new Map() });
    click(trigger());
    type("nothing-here");

    expect(document.body.textContent).toContain("No session matches");

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(search()!.value).toBe("");
    expect(document.body.textContent).toContain("auth-refactor");

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(rows()).toHaveLength(0);
  });

  it("offers the bare invocation with no sessions saved", () => {
    const onPick = vi.fn();
    render({ sessions: [], infoById: new Map(), onPick });
    click(trigger());

    expect(document.body.textContent).toContain("Nothing saved yet");
    click(rows()[0]);
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ kind: "memory-save", insert: "" }));
  });

  describe("while the terminal is working under a session", () => {
    const lit = () => container.querySelector("button[aria-expanded]")!;
    const accented = (el: Element) => el.className.includes("text-[var(--accent-purple)]");

    it("tints the brain and names the session, by title", () => {
      render({ attached: { session: "auth-refactor" } });

      expect(lit().getAttribute("aria-label")).toBe("Continuing Rework login");
      expect(accented(lit())).toBe(true);
      // Outline only: a filled glyph stops reading as a brain at 15px.
      expect(lit().querySelector("svg")!.getAttribute("fill")).toBe("none");
    });

    it("falls back to the session id before the list has loaded", () => {
      render({ attached: { session: "auth-refactor" }, infoById: new Map() });

      expect(lit().getAttribute("aria-label")).toBe("Continuing auth-refactor");
    });

    it("says a bare save is still waiting to be named", () => {
      render({ attached: {} });

      expect(lit().getAttribute("aria-label")).toBe("Recording a new session");
      expect(accented(lit())).toBe(true);
    });

    it("leaves an unmarked terminal's brain muted", () => {
      render();

      expect(trigger().getAttribute("aria-label")).toBe("Memory");
      expect(accented(trigger())).toBe(false);
    });

    it("marks the attached session in the list", () => {
      render({ attached: { session: "billing" } });
      click(lit());

      const marked = Array.from(document.querySelectorAll("body li[aria-current]"));
      expect(marked).toHaveLength(1);
      expect(marked[0].textContent).toContain("billing");
    });

    it("detaches and closes", () => {
      const onDetach = vi.fn();
      render({ attached: { session: "billing" }, onDetach });
      click(lit());

      expect(document.body.textContent).toContain("Continuing Stripe migration");
      click(rows().find((b) => b.textContent === "Detach")!);

      expect(onDetach).toHaveBeenCalledTimes(1);
      expect(rows()).toHaveLength(0);
    });
  });
});
