import { describe, expect, it } from "vitest";
import { anchorPauses, type WordCost } from "./pauseAnchors";

const PLAIN: WordCost = { say: 1, rest: 0, pause: 1.5, noPause: 0 };
const COMMA: WordCost = { say: 1, rest: 1.2, pause: 0, noPause: 0.3 };

// Ten words said at a steady 0.2 s each, with a comma after the eighth.
const tenWords = () => Array.from({ length: 10 }, (_, i) => (i === 7 ? COMMA : PLAIN));

describe("anchorPauses", () => {
  it("puts a pause after punctuation when the pace allows it", () => {
    const anchors = anchorPauses(tenWords(), [0, 2.54], [[1.84, 2.14]]);
    expect(anchors).toEqual([{ word: 7, start: 1.84, end: 2.14 }]);
  });

  it("puts a pause between two plain words when punctuation would mean a jump in pace", () => {
    const anchors = anchorPauses(tenWords(), [0, 2.3], [[0.6, 0.9]]);
    expect(anchors).toEqual([{ word: 2, start: 0.6, end: 0.9 }]);
  });

  it("lays several pauses in order, one per word at most", () => {
    const anchors = anchorPauses(tenWords(), [0, 2.84], [
      [0.6, 0.9],
      [2.14, 2.44],
    ]);
    expect(anchors.map((a) => a.word)).toEqual([2, 7]);
  });

  it("has nothing to anchor without pauses or with a single word", () => {
    expect(anchorPauses(tenWords(), [0, 2], [])).toEqual([]);
    expect(anchorPauses([PLAIN], [0, 1], [[0.2, 0.4]])).toEqual([]);
  });
});
