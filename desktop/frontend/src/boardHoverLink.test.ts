// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { linkedTo } from "./boardHoverLink";

function build(sidebar: string): HTMLElement {
  document.body.innerHTML = `
    <aside>${sidebar}</aside>
    <main>
      <div id="card" data-board-project="api 2" data-board-agent="claude_1"></div>
      <div data-board-project="web" data-board-agent="claude_1"></div>
    </main>`;
  return document.getElementById("card")!;
}

const ids = (els: Element[]) => els.map((el) => el.id);

describe("linkedTo", () => {
  it("lights a card's own row, and not a row of the same key in another project", () => {
    const card = build(`
      <div data-agent-rows="api 2"><button id="row" data-agent-row="claude_1"></button></div>
      <div data-agent-rows="web"><button id="other" data-agent-row="claude_1"></button></div>`);
    expect(ids(linkedTo(card))).toEqual(["row"]);
  });

  it("falls back to the row folding its project away, then its project's row", () => {
    let card = build(`
      <button id="project" data-project-row="api 2"></button>
      <button id="folder" data-folds="${"api\napi 2"}"></button>
      <button id="other" data-folds="api"></button>`);
    expect(ids(linkedTo(card))).toEqual(["folder"]);
    card = build(`<button id="project" data-project-row="api 2"></button>`);
    expect(ids(linkedTo(card))).toEqual(["project"]);
  });

  it("lights a sidebar row's card in its own project, and nothing for a row outside a list", () => {
    build(`
      <div data-agent-rows="api 2"><button id="row" data-agent-row="claude_1"></button></div>
      <button id="loose" data-agent-row="claude_1"></button>`);
    expect(ids(linkedTo(document.getElementById("row")!))).toEqual(["card"]);
    expect(linkedTo(document.getElementById("loose")!)).toEqual([]);
  });
});
