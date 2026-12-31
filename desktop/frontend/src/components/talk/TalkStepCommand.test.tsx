import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TalkStep } from "../../talk/plan";
import { TalkStepCommand } from "./TalkStepCommand";

const step = (over: Partial<TalkStep>): TalkStep => ({
  do: "action",
  project: "saas-app",
  services: [],
  action: "deploy",
  label: "Deploy",
  ...over,
});

describe("what an action in a plan runs", () => {
  it("is its command as written, whole on hover", () => {
    const html = renderToStaticMarkup(<TalkStepCommand step={step({ cmd: "./deploy.sh --token $TOKEN" })} />);
    expect(html).toContain("./deploy.sh --token $TOKEN</code>");
    expect(html).toContain('title="./deploy.sh --token $TOKEN"');
  });

  it("is a page for one that opens a page", () => {
    expect(renderToStaticMarkup(<TalkStepCommand step={step({ page: true, cmd: "" })} />)).toContain("Opens a page");
  });

  it("is nothing where a host doesn't say", () => {
    expect(renderToStaticMarkup(<TalkStepCommand step={step({})} />)).toBe("");
  });
});
