// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VisualConfigEditor } from "./VisualConfigEditor";

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../hooks/useClaudeAccountsOf", () => ({
  useClaudeAccountsOf: () => ({ accounts: [], statuses: {}, usage: {}, pool: null }),
}));
vi.mock("../store/claudeAccountPin", () => ({ openClaudeAccountSettings: vi.fn() }));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("VisualConfigEditor", () => {
  it("keeps malformed YAML recoverable in source view", async () => {
    const onChange = vi.fn();
    const onEditYaml = vi.fn();
    const content = `actions:
  review-worktree:
    cmd: claude "PR links to review: {{prs}}. Follow the instructions."
`;

    await act(async () => {
      root.render(
        <VisualConfigEditor
          projectName="web"
          content={content}
          onChange={onChange}
          onEditYaml={onEditYaml}
        />,
      );
    });

    expect(container.textContent).toContain("Form view is unavailable");
    expect(container.textContent).toContain(
      "Nested mappings are not allowed in compact mappings",
    );

    const button = [...container.querySelectorAll("button")].find((candidate) =>
      candidate.textContent?.includes("Edit YAML source"),
    );
    expect(button).toBeDefined();

    await act(async () => button?.click());

    expect(onEditYaml).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("opens a row added to an earlier section, leaving later rows closed", async () => {
    const onChange = vi.fn();
    const content = "services:\n  web:\n    cmd: pnpm dev\nactions:\n  test:\n    cmd: pnpm test\n";
    await act(async () => {
      root.render(<VisualConfigEditor projectName="web" content={content} onChange={onChange} onEditYaml={vi.fn()} />);
    });
    const addService = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Add service"));
    await act(async () => addService!.click());
    const next = onChange.mock.calls.at(-1)![0] as string;
    await act(async () => {
      root.render(<VisualConfigEditor projectName="web" content={next} onChange={onChange} onEditYaml={vi.fn()} />);
    });
    const row = (label: string) =>
      [...container.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")].find((b) =>
        b.textContent?.includes(label),
      );
    expect(row("new-service")?.getAttribute("aria-expanded")).toBe("true");
    expect(row("test")?.getAttribute("aria-expanded")).toBe("false");
  });

  describe("a service", () => {
    const type = async (input: HTMLInputElement, value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    const inputWith = (value: string) =>
      [...container.querySelectorAll<HTMLInputElement>("input")].find((input) => input.value === value);

    // Keeps the edited text, as the editor around the form does.
    const open = async (content: string, ...rows: string[]) => {
      let yaml = content;
      const draw = () =>
        root.render(<VisualConfigEditor projectName="web" content={yaml} onChange={change} onEditYaml={vi.fn()} />);
      const change = (next: string) => {
        yaml = next;
        draw();
      };
      await act(async () => draw());
      for (const row of rows) {
        const button = [...container.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")].find((b) =>
          b.textContent?.startsWith(row),
        );
        await act(async () => button!.click());
      }
      return () => yaml;
    };

    it("opens with variables written without quotes", async () => {
      await open("services:\n  api:\n    cmd: serve\n    env:\n      WORKERS: 4\n      DEBUG: true\n", "api");
      expect(inputWith("4")).toBeDefined();
      expect(inputWith("true")).toBeDefined();
    });

    it("keeps its place in a profile while it's renamed, and leaves it when deleted", async () => {
      const yaml = await open("services:\n  api: serve\n  web: dev\nprofiles:\n  full: [api, web]\n", "api", "full");
      const ticked = () =>
        [...container.querySelectorAll<HTMLInputElement>("input[type=checkbox]:checked")].map(
          (box) => box.parentElement!.textContent,
        );
      const name = inputWith("api")!;
      await type(name, "");
      await type(name, "backend");
      expect(yaml()).toBe("services:\n  backend: serve\n  web: dev\nprofiles:\n  full: [backend, web]\n");
      expect(ticked()).toEqual(["backend", "web"]);

      await act(async () => container.querySelector<HTMLButtonElement>("button[aria-label='Remove backend']")!.click());
      expect(yaml()).toBe("services:\n  web: dev\nprofiles:\n  full: [web]\n");
      expect(ticked()).toEqual(["web"]);
    });
  });

  describe("Display", () => {
    const render = async (content: string, onChange = vi.fn()) => {
      await act(async () => {
        root.render(<VisualConfigEditor projectName="web" content={content} onChange={onChange} onEditYaml={vi.fn()} />);
      });
      const card = [...container.querySelectorAll("button")].find((candidate) =>
        candidate.textContent?.includes("make ios"),
      );
      await act(async () => card?.click());
      const label = [...container.querySelectorAll("label")].find((candidate) =>
        candidate.textContent?.startsWith("Display"),
      );
      return { select: label!.querySelector("select")!, onChange };
    };

    const labels = (select: HTMLSelectElement) => [...select.options].map((option) => option.textContent);
    const pick = async (select: HTMLSelectElement, value: string) => {
      await act(async () => {
        select.value = value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
    };

    it("shows the zone a button sits in as its own option", async () => {
      const { select } = await render("actions:\n  ios:\n    cmd: make ios\n    display: build\n");
      expect(select.value).toBe("build");
      expect(labels(select)).toEqual(["Header (default)", "Footer", "Zone “build”"]);
    });

    it("moves a zone button to the header when the header is picked", async () => {
      const { select, onChange } = await render("actions:\n  ios:\n    cmd: make ios\n    display: build\n");
      await pick(select, "");
      expect(onChange).toHaveBeenCalledOnce();
      expect(onChange.mock.calls[0][0]).not.toContain("display");
    });

    it("keeps the zone when something else changes", async () => {
      const { onChange } = await render("actions:\n  ios:\n    cmd: make ios\n    display: build\n");
      const label = [...container.querySelectorAll("label")].find((candidate) => candidate.textContent?.startsWith("Label"));
      const input = label!.querySelector("input")!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "iOS");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(onChange.mock.calls[0][0]).toContain("display: build");
    });

    it("moves a zone button to the footer", async () => {
      const { select, onChange } = await render("actions:\n  ios:\n    cmd: make ios\n    display: build\n");
      await pick(select, "footer");
      expect(onChange.mock.calls[0][0]).toContain("display: footer");
    });

    it("offers a terminal's zone the same way", async () => {
      const { select } = await render("terminals:\n  ios:\n    cmd: make ios\n    display: build\n");
      expect(select.value).toBe("build");
      expect(labels(select)).toContain("Zone “build”");
    });

    it.each(["", "header", "button", "footer"])("adds no zone option for %j", async (display) => {
      const { select } = await render(`actions:\n  ios:\n    cmd: make ios\n    display: "${display}"\n`);
      expect(labels(select)).toEqual(["Header (default)", "Footer"]);
    });

    it("keeps the legacy menu option for a menu button", async () => {
      const { select } = await render("actions:\n  ios:\n    cmd: make ios\n    display: menu\n");
      expect(select.value).toBe("menu");
      expect(labels(select)).toEqual(["Header (default)", "Footer", "Menu (legacy)"]);
    });
  });
});
