// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { pageSpeech, sentenceRange, wordAtChar, wordRange } from "./pageSpeech";

const page = (html: string) => {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.replaceChildren(root);
  return pageSpeech(root);
};

describe("pageSpeech", () => {
  it("reads each block on a line of its own", () => {
    const speech = page("<h2>Done</h2><p>The build <strong>passes</strong> now.</p><ul><li>One</li><li>Two</li></ul>");
    expect(speech.text).toBe("Done\nThe build passes now.\nOne\nTwo");
  });

  it("marks each word where it shows, without the punctuation around it", () => {
    const speech = page("<p>Hello, <em>wor</em>ld! (yes)</p>");
    expect(speech.words.map((w) => wordRange(w).toString())).toEqual(["Hello", "world", "yes"]);
    expect(speech.words.map((w) => speech.text.slice(w.start, w.end))).toEqual(["Hello,", "world!", "(yes)"]);
  });

  it("leaves out code blocks, buttons and what's marked to skip", () => {
    const speech = page(
      '<p>Run this:</p><div data-speech-skip><span>bash</span><pre><code>npm test</code></pre></div>' +
        "<p>Then <code>lint</code> it.<button>Copy</button></p><div data-find-skip>Actions</div>",
    );
    expect(speech.text).toBe("Run this:\nThen lint it.");
  });

  it("reads a block of plain text marked to speak, each line on its own", () => {
    const speech = page("<pre data-speech><code>Say hi.\nThen  wave\n\nbye</code></pre><pre>npm test</pre>");
    expect(speech.text).toBe("Say hi.\nThen wave\nbye");
    expect(speech.words.map((w) => wordRange(w).toString())).toEqual(["Say", "hi", "Then", "wave", "bye"]);
    expect(sentenceRange(speech, speech.words[3]).toString()).toBe("Then  wave");
  });

  it("skips links and decoration, and reads a file's path as the file", () => {
    const speech = page("<p>✅ Fixed src/components/App.tsx: see https://example.com/x and/or 2024/01/02 under /docs/api.</p>");
    expect(speech.text).toBe("Fixed App.tsx: see and/or 2024/01/02 under /docs/api.");
  });

  it("reads a range written with a tilde as one, marked where it shows", () => {
    const speech = page("<p>It takes 5~10 min.</p>");
    expect(speech.text).toBe("It takes 5–10 min.");
    expect(wordRange(speech.words[2]).toString()).toBe("5~10");
  });

  it("pauses where a dash stood between words", () => {
    expect(page("<p>Done — all tests pass - mostly; ok — </p><p>— Next</p>").text).toBe("Done, all tests pass, mostly; ok,\nNext");
  });

  it("collapses whitespace and line breaks inside a block", () => {
    const speech = page("<p>  one\n   two<br>three  </p>");
    expect(speech.text).toBe("one two\nthree");
  });

  it("groups words into sentences, a block always starting one", () => {
    const speech = page("<p>First one. Second one</p><p>Third</p>");
    const sentence = (i: number) => sentenceRange(speech, speech.words[i]).toString();
    expect(sentence(0)).toBe("First one.");
    expect(sentence(2)).toBe("Second one");
    expect(sentence(4)).toBe("Third");
  });

  it("is empty for a page with nothing to say", () => {
    expect(page("<pre>x</pre><p> — </p>")).toEqual({ text: "", words: [], sentences: [], parts: [] });
  });
});

describe("wordAtChar", () => {
  it("is the word that starts at or before the offset", () => {
    const speech = page("<p>alpha beta gamma</p>");
    expect(wordRange(wordAtChar(speech.words, 0)!).toString()).toBe("alpha");
    expect(wordRange(wordAtChar(speech.words, 6)!).toString()).toBe("beta");
    expect(wordRange(wordAtChar(speech.words, 8)!).toString()).toBe("beta");
    expect(wordRange(wordAtChar(speech.words, 99)!).toString()).toBe("gamma");
    expect(wordAtChar([], 3)).toBeNull();
  });
});
