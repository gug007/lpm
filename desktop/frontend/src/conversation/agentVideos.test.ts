import { describe, expect, it } from "vitest";
import { videoClock } from "../videoProgress";
import { videoPlacesKey, withAgentVideos, type AgentVideo } from "./agentVideos";
import { conversationRows, type ConversationRow } from "./rows";
import type { ConversationItem } from "./types";

const T0 = new Date(2026, 11, 26, 21, 6).getTime();
const MIN = 60_000;
const FILE = "/v/tour/tour.mp4";

const prompt = (id: string, minute: number, text = "/explaincast Tour"): ConversationItem => ({
  id,
  at: T0 + minute * MIN,
  kind: "prompt",
  text,
});
const says = (id: string, minute: number, path?: string): ConversationItem => ({
  id,
  at: T0 + minute * MIN,
  kind: "text",
  text: id,
  ...(path ? { media: [{ path, kind: "video", made: true }] } : {}),
});
const over = (id: string, minute: number): ConversationItem => ({
  id,
  at: T0 + minute * MIN,
  kind: "notice",
  notice: "background",
  text: "Background work is over",
});
const video = (minute: number, more: Partial<AgentVideo> = {}): AgentVideo => ({
  id: "/v/tour",
  title: "Tour",
  stage: "making",
  step: 2,
  startedAt: T0 + MIN,
  runAt: T0 + minute * MIN,
  ...more,
});
const ready = (minute: number) => video(minute, { stage: "ready", media: { path: FILE, kind: "video", made: true } });

const ids = (rows: ConversationRow[]) => rows.map((row) => row.id);
const placed = (items: ConversationItem[], videos: AgentVideo[]) =>
  ids(withAgentVideos(conversationRows(items, false, { now: T0 }), items, videos));

describe("withAgentVideos", () => {
  const asked = [prompt("p1", 0), says("a1", 13)];

  it("keeps a video under everything its prompt led to, the agent's own turns too", () => {
    expect(placed(asked, [video(5)])).toEqual(["p1", "a1", "videos:p1"]);
    const goesOn = [...asked, over("n1", 14), says("a2", 15)];
    expect(placed(goesOn, [video(14)]).at(-1)).toBe("videos:p1");
  });

  it("stays with its prompt once the person goes on, above the line between the two", () => {
    const later = [...asked, prompt("p2", 90, "And the docs?"), says("a2", 91)];
    expect(placed(later, [video(5)])).toEqual(["p1", "a1", "videos:p1", "gap:p2", "p2", "a2"]);
  });

  it("goes with the prompt its newest run is for", () => {
    const later = [...asked, prompt("p2", 20, "Make the title shorter"), says("a2", 21)];
    expect(placed(later, [video(22)])).toEqual(["p1", "a1", "p2", "a2", "videos:p2"]);
  });

  it("gives its place to the reply that shows the finished file", () => {
    const told = [...asked, over("n1", 14), says("a2", 15, FILE)];
    expect(placed([...asked, over("n1", 14)], [ready(14)])).toContain("videos:p1");
    expect(placed(told, [ready(14)])).not.toContain("videos:p1");
    expect(placed(told, [video(16)]), "made again since").toContain("videos:p1");
  });

  it("lets go of one that came to nothing once the person has gone on", () => {
    const failed = video(5, { stage: "failed" });
    expect(placed(asked, [failed])).toContain("videos:p1");
    expect(placed([...asked, prompt("p2", 20)], [failed])).not.toContain("videos:p1");
  });

  it("shows several of one prompt together", () => {
    const rows = withAgentVideos(conversationRows(asked, false, { now: T0 }), asked, [
      video(3, { id: "/v/low" }),
      video(4, { id: "/v/high" }),
    ]);
    expect(rows.at(-1)).toEqual({ kind: "videos", id: "videos:p1", ids: ["/v/low", "/v/high"], since: T0 });
  });

  it("leaves out one asked for before anything the chat holds, and the rows as they are without any", () => {
    const rows = conversationRows(asked, false, { now: T0 });
    expect(withAgentVideos(rows, asked, [video(-5)])).toBe(rows);
    expect(withAgentVideos(rows, asked, [])).toBe(rows);
  });
});

it("tells a video that moved to another place from one that only got further", () => {
  const now = { label: "Rendering the video", percent: 40 };
  expect(videoPlacesKey([video(5)])).toBe(videoPlacesKey([video(5, { step: 3, now })]));
  expect(videoPlacesKey([video(5)])).not.toBe(videoPlacesKey([ready(5)]));
});

it("counts down once the end is known, and up from the prompt until then", () => {
  expect(videoClock(video(5), T0, T0 + 30_000)).toBe("just started");
  expect(videoClock(video(5), T0, T0 + 3 * MIN)).toBe("3 min so far");
  const now = { label: "Rendering the video", percent: 62, endsAt: T0 + 10 * MIN };
  expect(videoClock(video(5, { now }), T0, T0 + 5 * MIN)).toBe("5 min left");
});
