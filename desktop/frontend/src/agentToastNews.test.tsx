// @vitest-environment happy-dom
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { agentToastOf, turnRan, type AgentNews } from "./agentToastNews";
import { plainText } from "./notifications/toastText";
import { STATUS_ERROR } from "./types";

const NOW = new Date(2026, 11, 27, 12, 0).getTime();
const news = (state: AgentNews["row"]["state"], more: Partial<AgentNews> = {}): AgentNews => ({
  row: { title: "Codex", provider: "Codex", state },
  where: "ml-pipeline",
  ...more,
});
const body = (about: AgentNews) => {
  const { content } = agentToastOf(about, NOW).options;
  const host = document.createElement("div");
  host.innerHTML = content ? renderToStaticMarkup(<>{content}</>) : "";
  return host.textContent;
};

describe("agentToastOf", () => {
  it("names the agent once when its tab has no name of its own", () => {
    expect(agentToastOf(news("needs-you"), NOW)).toMatchObject({
      kind: "warning",
      title: "Codex needs you",
      options: { description: "ml-pipeline", content: undefined },
    });
    const named = news("done", { row: { title: "Fix login", provider: "Codex", state: "done" } });
    expect(agentToastOf(named, NOW)).toMatchObject({
      title: "Fix login finished",
      options: { description: "ml-pipeline · Codex" },
    });
  });

  it("names the connected computer, whose name outlives a long project's", () => {
    const { description } = agentToastOf(
      news("error", { computer: "Studio", ran: 252_400, row: { title: "Fix login", provider: "Codex", state: "error" } }),
      NOW,
    ).options;
    expect(plainText(description)).toBe("ml-pipeline on Studio · Codex · after 4m 12s");
    const [project, rest] = (description as ReactElement<{ children: ReactElement<{ className: string }>[] }>).props.children;
    expect(project.props.className).toContain("shrink-[1000]");
    expect(rest.props.className).not.toContain("shrink-[");
  });

  it("shows what the agent asks", () => {
    expect(body(news("needs-you", { question: "Refit the model?\nmake refit" }))).toBe("Refit the model?\nmake refit");
  });

  it("says why it stopped, after how long, and copies that", () => {
    const said = news("error", { ran: 252_400, problem: { text: "API Error: 529 Overloaded." } });
    expect(agentToastOf(said, NOW)).toMatchObject({
      title: "Codex hit a problem",
      options: { description: "ml-pipeline · after 4m 12s", copy: "API Error: 529 Overloaded." },
    });
    expect(body(said)).toBe("API Error: 529 Overloaded.");
  });

  it("names a limit and when it resets", () => {
    const limit = { headline: "Claude hit its 5-hour limit", resetsAt: NOW + 80 * 60_000 };
    const { title, options } = agentToastOf(news("error", { problem: { text: "x", limit } }), NOW);
    expect(title).toBe("Codex stopped at a usage limit");
    expect(options.copy).toMatch(/^Claude hit its 5-hour limit\. It resets at 1:20.PM\.$/);
    const unknown = { ...limit, resetsAt: 0 };
    expect(body(news("error", { problem: { limit: unknown } }))).toBe("Claude hit its 5-hour limit.");
  });

  it("offers nothing to copy without a reason", () => {
    expect(agentToastOf(news("error"), NOW).options).toMatchObject({ copy: null, content: undefined });
    expect(agentToastOf(news("error", { problem: { text: null } }), NOW).options.copy).toBeNull();
  });
});

it("times a turn only when its start was seen", () => {
  const entry = { key: "codex_1", value: STATUS_ERROR, priority: 0, timestamp: NOW };
  expect(turnRan({ ...entry, turnStart: NOW - 5000 })).toBe(5000);
  expect(turnRan(entry)).toBeUndefined();
  expect(turnRan(undefined)).toBeUndefined();
});
