import { describe, expect, it } from "vitest";
import { captionAt, parseCaptions, sentences } from "./captions";

const VTT = `WEBVTT

NOTE made by explaincast

1
00:00:00.508 --> 00:00:06.008 align:center
How the <b>recorder</b> works
&amp; what it is.

00:07.500 --> 01:02:08.000
Second`;

describe("captions", () => {
  it("reads what a file shows and when", () => {
    expect(parseCaptions(VTT)).toEqual([
      { at: 0.508, end: 6.008, text: "How the recorder works & what it is." },
      { at: 7.5, end: 3728, text: "Second" },
    ]);
    expect(parseCaptions(VTT.replace(/\n/g, "\r\n"))).toHaveLength(2);
    expect(parseCaptions("not captions")).toEqual([]);
  });

  it("keeps escaped text literal and skips unfinished cue tags", () => {
    const cue = "00:01.000 --> 00:02.000\n<v Sam>Type &lt;b&gt; <i>here</i></v> <ScRiPt";
    expect(parseCaptions(cue)).toEqual([{ at: 1, end: 2, text: "Type <b> here" }]);
  });

  it("doesn't assemble an entity across cue tags", () => {
    const cue = "00:01.000 --> 00:02.000\n&l<b>t;</b>script";
    expect(parseCaptions(cue)[0].text).toBe("&lt;script");
  });

  it("shows a line until its end, or the next when it has none", () => {
    const read = parseCaptions(VTT);
    expect(captionAt(read, 0)).toBeUndefined();
    expect(captionAt(read, 6)).toBe("How the recorder works & what it is.");
    expect(captionAt(read, 7)).toBeUndefined();
    expect(captionAt([{ at: 0, text: "a" }, { at: 5, text: "b" }], 4.9)).toBe("a");
  });

  it("joins the lines into sentences, one starting inside a line from about there", () => {
    const line = (at: number, end: number, text: string) => ({ at, end, text });
    expect(
      sentences([
        line(0, 4, "You type a code at checkout,"),
        line(4, 6, "here SPRING20."),
        line(9, 19, "It costs $3.50, e.g. today. The page"),
        line(19, 21, "asks “Is it valid?”"),
        line(24, 26, "And ends without a stop"),
      ]),
    ).toEqual([
      { at: 0, text: "You type a code at checkout, here SPRING20." },
      { at: 9, text: "It costs $3.50, e.g. today." },
      { at: 9 + (10 * 28) / 36, text: "The page asks “Is it valid?”" },
      { at: 24, text: "And ends without a stop" },
    ]);
    expect(sentences([])).toEqual([]);
  });
});
