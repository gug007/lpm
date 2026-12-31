// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingPrompt } from "../../conversation/pending";
import type { ConversationItem, PromptItem } from "../../conversation/types";
import { formatQuote } from "../composerQuote";
import { supportOwnWords } from "../../support/supportOwnWords";
import { supportPrompt } from "../../support/supportPrompt";
import { fencedBlock } from "../../mentionGitCapture";
import { ConversationPendingPrompt } from "./ConversationPendingPrompt";
import { ConversationPrompt } from "./ConversationPrompt";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";
import { ConversationStateProvider } from "./ConversationStateProvider";
import { KeptFolds } from "./keptFolds";
import { ConversationKeptContext } from "./useKept";
import { usePromptQuotes } from "./usePromptQuotes";

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  SetClipboardText: copied,
  AgentConversationImage: () => new Promise(() => {}),
  AgentConversationDetail: (...args: unknown[]) => readDetail(...args),
}));
vi.mock("../MessageCodeBlock", () => ({
  MessageCodeBlock: ({ code, lang }: { code: string; lang: string }) => <pre data-lang={lang}>{code}</pre>,
}));

const readDetail = vi.hoisted(() => vi.fn());
const copied = vi.hoisted(() => vi.fn(async () => {}));
let container: HTMLDivElement;
let root: Root;
let scope: ConversationScope;
const state = { live: false, revealed: false, rewind: vi.fn() } as never;

const reply: ConversationItem = { id: "r1", kind: "text", text: "The migration **drops** the table first.", at: 0 };

const folds = new KeptFolds();

function Quotes({ items, children }: { items: ConversationItem[]; children: (q: ReturnType<typeof usePromptQuotes>) => React.ReactNode }) {
  return <>{children(usePromptQuotes(items, [], [], folds, { current: null }, () => {}, "Claude"))}</>;
}

function show(node: React.ReactNode, items: ConversationItem[] = [], shown = state) {
  act(() =>
    root.render(
      <Quotes items={items}>
        {(quotes) => (
          <ConversationScopeContext.Provider value={{ ...scope, ...quotes }}>
            <ConversationKeptContext.Provider value={new KeptFolds()}>
              <ConversationStateProvider value={shown}>{node}</ConversationStateProvider>
            </ConversationKeptContext.Provider>
          </ConversationScopeContext.Provider>
        )}
      </Quotes>,
    ),
  );
}

const asked = (text: string, more: Partial<PromptItem> = {}): PromptItem => ({ id: "p1", kind: "prompt", text, at: 0, ...more });
const button = (label: string) => container.querySelector<HTMLElement>(`[aria-label="${label}"]`);
const byText = (text: string) =>
  [...container.querySelectorAll<HTMLElement>("button")].find((el) => el.textContent?.trim() === text);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  scope = {
    send: vi.fn(() => true),
    edit: vi.fn(),
    fork: vi.fn(),
    openPath: vi.fn(),
    resolve: (path: string) => path,
    scroller: { current: null },
    session: { provider: "claude", sessionId: "s" },
    projectName: "app",
    drafts: new Map(),
  } as unknown as ConversationScope;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("a sent prompt", () => {
  it("draws code as a code block and a captured block as a chip", () => {
    show(<ConversationPrompt item={asked(`Why?\n\`\`\`ts\nconst a = 1;\n\`\`\`\n${fencedBlock("api service logs", "GET /api 500")}`)} />);
    expect(container.querySelector("pre[data-lang='ts']")?.textContent).toBe("const a = 1;");
    const chip = container.querySelector<HTMLElement>("button[aria-haspopup='dialog']");
    expect(chip?.textContent).toContain("api");
    expect(container.textContent).not.toContain("GET /api 500");
    act(() => chip?.click());
    expect(document.body.querySelector("[role='dialog']")).not.toBeNull();
  });

  it("draws a block it was cut inside as its chip, once with all of it", async () => {
    const whole = `Why?\n${fencedBlock("api service logs", "GET /api 500\nGET /api 200")}`;
    readDetail.mockResolvedValue({ ok: true, item: "p1", parts: [{ style: "markdown", text: whole }] });
    show(<ConversationPrompt item={asked(`${whole.slice(0, whole.indexOf("200"))}…`, { cut: true, id: "logs" })} />);
    const chip = () => container.querySelector<HTMLElement>("button[aria-haspopup='dialog']");
    expect(chip()?.textContent).toContain("api");
    expect(container.textContent).not.toContain("GET /api 500");
    await act(async () => {});
    expect(readDetail).toHaveBeenCalledWith("app", "claude", "s", "logs", undefined);
    act(() => chip()?.click());
    expect(document.body.querySelector("[role='dialog']")?.textContent).toContain("GET /api 200");
  });

  it("leaves one cut in its words until it's opened", () => {
    readDetail.mockClear();
    show(<ConversationPrompt item={asked("A long story about the shop…", { cut: true, id: "story" })} />);
    expect(readDetail).not.toHaveBeenCalled();
  });

  it("has find look again once the rest of one it unfolded is drawn", async () => {
    const start = "A long story about the shop";
    readDetail.mockResolvedValue({ ok: true, item: "p1", parts: [{ style: "markdown", text: `${start} and its kiwifruit` }] });
    const seen: boolean[] = [];
    scope.onReadIn = () => seen.push(container.textContent!.includes("kiwifruit"));
    const finding = { ...(state as object), revealed: true } as never;
    show(<ConversationPrompt item={asked(`${start}…`, { cut: true, id: "fruit" })} />, [], finding);
    expect(seen).toEqual([]);
    await act(async () => {});
    expect(seen).toEqual([true]);
  });

  it("reads a leading slash command in blue", () => {
    show(<ConversationPrompt item={asked("/lpm-memory auth-refactor")} />);
    const pill = [...container.querySelectorAll("span")].find((el) => el.textContent === "/lpm-memory");
    expect(pill?.className).toContain("font-mono");
  });

  it("shows a quote with the reply it came from, and goes back to it", () => {
    show(<ConversationPrompt item={asked(`${formatQuote("The migration drops the table first.")}Is that safe?`, { id: "p2" })} />, [
      reply,
      asked("x", { id: "p2" }),
    ]);
    const quote = [...container.querySelectorAll("button")].find((el) => el.title === "Show the reply");
    expect(quote?.textContent).toContain("Claude");
    expect(quote?.textContent).toContain("The migration drops the table first.");
  });

  it("opens the pages and files it names", async () => {
    const { BrowserOpenURL } = await import("../../../bridge/runtime");
    show(<ConversationPrompt item={asked("See https://lpm.cx/docs/ and src/app/main.ts")} />);
    const link = container.querySelector<HTMLAnchorElement>("a[href='https://lpm.cx/docs/']");
    expect(link?.textContent).toBe("lpm.cx/docs");
    act(() => link?.click());
    expect(BrowserOpenURL).toHaveBeenCalledWith("https://lpm.cx/docs/");
    expect(container.textContent).toContain("main.ts");
    expect(container.textContent).not.toContain("src/app/main.ts");
  });

  it("shows its time beside it, and keeps no row under it for its actions", () => {
    show(<ConversationPrompt item={asked("Ship it", { at: new Date(2026, 0, 5, 14, 5).getTime() })} />);
    const row = container.querySelector(".group\\/entry")!;
    expect(row.children).toHaveLength(1);
    expect(row.firstElementChild!.firstElementChild!.textContent).toMatch(/^(2:05 PM|14:05)$/);
    expect(button("Copy")!.closest(".absolute")).not.toBeNull();
  });

  it("says where it came from and keeps its actions under it", () => {
    show(<ConversationPrompt item={asked("Run the nightly check", { origin: { via: "automation", name: "nightly" } })} />);
    expect(container.textContent).toContain("Automation · nightly");
    for (const label of ["Copy", "Edit and resend", "Rewind to here", "Fork session", "Save as skill"]) {
      expect(button(label)).not.toBeNull();
    }
  });

  it("forks the conversation as it stood at this prompt's turn", () => {
    show(<ConversationPrompt item={asked("Try the other way", { id: "p7" })} />);
    act(() => button("Fork session")?.click());
    expect(scope.fork).toHaveBeenCalledWith("p7");
  });

  it("keeps its pictures in the bubble", () => {
    show(<ConversationPrompt item={asked("What's wrong here?", { images: 2 })} />);
    const bubble = container.querySelector(".rounded-\\[18px\\]");
    expect(bubble?.querySelectorAll("[class*='bg-[var(--bg-active)]']").length).toBe(2);
  });
});

describe("a prompt on its way", () => {
  const pending = (more: Partial<PendingPrompt> = {}): PendingPrompt => ({ id: "q1", text: "Ship it", at: 0, queued: false, ...more });

  it("says it's sending, or that the agent takes it mid-turn, not after the turn", () => {
    show(<ConversationPendingPrompt prompt={pending()} onDismiss={vi.fn()} onShowTerminal={vi.fn()} />);
    expect(container.querySelector("[role='status']")?.textContent).toBe("Sending…");
    show(<ConversationPendingPrompt prompt={pending({ queued: true })} onDismiss={vi.fn()} onShowTerminal={vi.fn()} />);
    const status = container.querySelector("[role='status']")?.textContent;
    expect(status).toBe("Sent · Claude reads it at its next step");
    expect(status).not.toContain("after this turn");
  });

  it("takes the reader to the panel a command opened in the terminal", () => {
    const onShowTerminal = vi.fn();
    const command = pending({ text: "/rewind", panel: true });
    show(<ConversationPendingPrompt prompt={command} onDismiss={vi.fn()} onShowTerminal={onShowTerminal} />);
    expect(container.querySelector("[role='status']")?.textContent).toContain("Open in the terminal");
    act(() => byText("Show terminal")?.click());
    expect(onShowTerminal).toHaveBeenCalled();
  });

  it("says when it didn't reach the agent, and can go again", () => {
    const onDismiss = vi.fn();
    show(<ConversationPendingPrompt prompt={pending({ failed: true })} onDismiss={onDismiss} onShowTerminal={vi.fn()} />);
    expect(container.querySelector("[role='alert']")?.textContent).toContain("Didn't reach the agent");
    act(() => byText("Retry")?.click());
    expect(scope.send).toHaveBeenCalledWith("Ship it");
    expect(onDismiss).toHaveBeenCalledWith("q1");
    act(() => byText("Edit")?.click());
    expect(scope.edit).toHaveBeenCalledWith("Ship it", {});
  });

  it("goes again, or back to the composer, with its pictures", () => {
    const parts = [" /tmp/shot.png ", " Ship it"];
    show(<ConversationPendingPrompt prompt={pending({ failed: true, parts })} onDismiss={vi.fn()} onShowTerminal={vi.fn()} />);
    act(() => byText("Retry")?.click());
    expect(scope.send).toHaveBeenCalledWith(parts);
    act(() => byText("Edit")?.click());
    expect(scope.edit).toHaveBeenCalledWith("[Image #1] Ship it", { "1": "/tmp/shot.png" });
  });

  it("says a shell command is running, not that it didn't arrive", () => {
    const onShowTerminal = vi.fn();
    const command = pending({ text: "!npm test", shell: true });
    show(<ConversationPendingPrompt prompt={command} onDismiss={vi.fn()} onShowTerminal={onShowTerminal} />);
    expect(container.querySelector("[role='status']")?.textContent).toContain("Running in the terminal");
    act(() => byText("Show terminal")?.click());
    expect(onShowTerminal).toHaveBeenCalled();
  });

  it("shows a support report in the person's own words, with the whole message under a line", async () => {
    const report = "The terminal goes blank";
    const brief = { version: "0.7.96", platform: "macOS 15.6", sourceRef: "v0.7.96", branch: "support/1" };
    const images = [{ token: 1, path: "/tmp/a.png" }];
    const attachments = [{ id: "f", kind: "file" as const, label: "steps.txt", path: "/tmp/steps.txt" }];
    const sent = supportPrompt({ ...brief, report: `${report} [Image #1]`, images, attachments });
    const openFile = vi.fn();
    scope = { ...scope, openFile, isFile: async () => false, own: supportOwnWords({ report: `${report} [Image #1]`, images, attachments }) };
    show(<ConversationPrompt item={asked(sent)} />);

    const bubble = container.querySelector('[data-entry="p1"]')!;
    expect(bubble.querySelector("p")!.textContent).toBe(report);
    expect([...bubble.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Image 1", "steps.txt"]);
    act(() => byText("steps.txt")!.click());
    expect(openFile).toHaveBeenCalledWith("/tmp/steps.txt");

    const line = [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Sent with your version, "))!;
    expect(line.textContent).toMatch(/ and what support may do$/);
    expect(container.textContent).not.toContain("You're lpm support");
    act(() => line.click());
    expect(container.textContent).toContain("You're lpm support");
    act(() => line.click());
    expect(container.textContent).not.toContain("You're lpm support");

    await act(async () => button("Copy")!.click());
    expect(copied).toHaveBeenLastCalledWith(report);

    show(<ConversationPrompt item={asked(sent.replace("goes blank", "goes black"))} />);
    expect(container.textContent).toContain("goes black");
    expect(container.textContent).not.toContain("Sent with your version");

    show(<ConversationPrompt item={asked("Thanks, open the pull request")} />);
    expect(container.textContent).toContain("Thanks, open the pull request");
    expect(container.textContent).not.toContain("Sent with your version");
  });
});
