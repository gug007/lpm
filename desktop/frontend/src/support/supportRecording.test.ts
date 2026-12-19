// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { clickedWhat, clock, recordingLabel, recordingTimeline } from "./supportRecording";

describe("supportRecording", () => {
  it("names what a click landed on as the user saw it", () => {
    document.body.innerHTML = `
      <button id="stop"><svg></svg><span id="label">Stop web</span></button>
      <button id="icon" aria-label="Open terminal"><svg id="glyph"></svg></button>
      <input id="search" placeholder="Search projects" />
      <div id="bare"></div>`;
    expect(clickedWhat(document.getElementById("label")!)).toBe('"Stop web"');
    expect(clickedWhat(document.getElementById("glyph")!)).toBe('"Open terminal"');
    expect(clickedWhat(document.getElementById("search")!)).toBe('"Search projects"');
    expect(clickedWhat(document.getElementById("bare")!)).toBe("lpm's window");
  });

  it("writes the timeline an agent reads", () => {
    expect(clock(64_400)).toBe("1:04");
    expect(recordingLabel(24_000, 1)).toBe("Screen recording · 0:24, 1 click");
    const timeline = recordingTimeline("/s/recording.mp4", 24_000, "/s/frame-00.png", [
      { at: 3_200, what: '"Stop web"', frame: "/s/frame-01.png" },
      { at: 7_900, what: "lpm's window" },
    ]);
    expect(timeline).toBe(
      [
        "A 0:24 screen recording of lpm's window, clicks circled: /s/recording.mp4",
        "",
        "What I clicked, each with a picture of the window half a second later:",
        "0:00  the start  /s/frame-00.png",
        '0:03  clicked "Stop web"  /s/frame-01.png',
        "0:08  clicked lpm's window",
        "",
      ].join("\n"),
    );
  });
});
