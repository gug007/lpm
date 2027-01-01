// Finds text in a browser tab's page for lpm's Find bar (browser_find.rs) and
// marks it with the engine's own highlights, which add nothing to the page. Run
// again for every question; what it keeps is under a name of its own.
((KEY, query, step, stay) => {
  const MAX = 1000;
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TEXTAREA", "SELECT", "IFRAME", "OBJECT", "CANVAS", "SVG"]);
  // A line of its own, which no space in the query matches.
  const BREAK = "\0";
  const ALL = "lpm-find";
  const ON = "lpm-find-on";
  const marks = typeof Highlight === "function" && CSS.highlights ? CSS.highlights : null;
  const state =
    window[KEY] ??
    Object.defineProperty(window, KEY, { value: { at: null, sheet: null, sheets: new Set() } })[KEY];

  const clear = () => {
    marks?.delete(ALL);
    marks?.delete(ON);
    for (const root of state.sheets) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((s) => s !== state.sheet);
    state.sheets.clear();
    if (!marks && state.at) getSelection()?.removeAllRanges();
    state.at = null;
  };
  if (!query) {
    clear();
    return JSON.stringify([0, 0]);
  }

  const blocks = new Map();
  const blockOf = (el) => {
    if (!el) return null;
    let block = blocks.get(el);
    if (block === undefined) {
      const { display } = getComputedStyle(el);
      block = /^(inline|contents|ruby)/.test(display) && display !== "inline-block" ? blockOf(el.parentElement) : el;
      blocks.set(el, block);
    }
    return block;
  };
  const drawn = new Map();
  const isDrawn = (el) => {
    let on = drawn.get(el);
    if (on === undefined) {
      on = el.checkVisibility
        ? el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
        : el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
      drawn.set(el, on);
    }
    return on;
  };

  const found = [];
  const words = query.trim() ? query.trim().split(/\s+/) : [];
  const wanted = new RegExp(
    words.map((word) => word.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&")).join("\\s+") || "\\s+",
    "gi",
  );

  const search = (root) => {
    let pieces = [];
    let text = "";
    let block = null;
    const flush = () => {
      let i = 0;
      const spot = (at, end) => {
        while (i + 1 < pieces.length && (end ? pieces[i + 1].start < at : pieces[i + 1].start <= at)) i += 1;
        return [pieces[i].node, at - pieces[i].start];
      };
      wanted.lastIndex = 0;
      for (let hit = wanted.exec(text); hit && found.length <= MAX; hit = wanted.exec(text)) {
        const range = document.createRange();
        range.setStart(...spot(hit.index, false));
        range.setEnd(...spot(hit.index + hit[0].length, true));
        if (range.getClientRects().length > 0) found.push({ range, root });
      }
      pieces = [];
      text = "";
    };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (node) =>
      node.nodeType === 1 && SKIP.has(node.tagName.toUpperCase()) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    );
    for (let node = walker.nextNode(); node && found.length <= MAX; node = walker.nextNode()) {
      if (node.nodeType === 1) {
        if (node.tagName === "BR") text += BREAK;
        if (node.shadowRoot) {
          flush();
          search(node.shadowRoot);
        }
        continue;
      }
      const el = node.parentElement ?? root.host;
      if (!node.data || !el || !isDrawn(el)) continue;
      const own = blockOf(el);
      if (own !== block) text += BREAK;
      block = own;
      pieces.push({ start: text.length, node });
      text += node.data;
    }
    flush();
  };
  search(document);
  const more = found.length > MAX;
  if (more) found.pop();

  const before = state.at;
  let on = before
    ? found.findIndex(
        ({ range }) => range.startContainer === before.startContainer && range.startOffset >= before.startOffset,
      )
    : -1;
  if (on < 0) on = found.findIndex(({ range }) => range.getBoundingClientRect().bottom > 0);
  else if (step !== 0) on += found[on].range.startOffset === before.startOffset ? step : Math.min(step, 0);
  if (found.length === 0) {
    clear();
    return JSON.stringify([0, 0]);
  }
  on = (Math.max(on, step < 0 ? -1 : 0) + found.length) % found.length;

  const { range, root } = found[on];
  clear();
  state.at = range.cloneRange();
  if (marks) {
    state.sheet ??= new CSSStyleSheet();
    state.sheet.replaceSync(
      `::highlight(${ALL}){background-color:#ffe58a;color:#1b1c1f}::highlight(${ON}){background-color:#ff9632;color:#1b1c1f}`,
    );
    for (const { root } of found) {
      if (state.sheets.has(root)) continue;
      state.sheets.add(root);
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, state.sheet];
    }
    const rest = new Highlight(...found.filter((_, i) => i !== on).map((match) => match.range));
    const one = new Highlight(range);
    one.priority = 1;
    marks.set(ALL, rest);
    marks.set(ON, one);
  } else {
    const selection = getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  const answer = JSON.stringify([on + 1, found.length, more]);
  if (stay) return answer;

  // Every box it's in that scrolls by itself, then the page.
  const middle = (at, size, from, room) => (at < from || at + size > from + room ? at + size / 2 - from - room / 2 : 0);
  const reveal = (view, scroller) => {
    const at = range.getBoundingClientRect();
    const left = middle(at.left, at.width, view.left, view.width);
    const top = middle(at.top, at.height, view.top, view.height);
    if (left || top) scroller.scrollBy({ left, top, behavior: "instant" });
  };
  for (let el = range.startContainer.parentElement ?? root.host; el; el = el.parentElement ?? el.getRootNode().host) {
    if (el === document.body || el === document.documentElement) break;
    const { overflowX, overflowY } = getComputedStyle(el);
    if (/auto|scroll/.test(`${overflowX} ${overflowY}`)) reveal(el.getBoundingClientRect(), el);
  }
  reveal({ left: 0, top: 0, width: innerWidth, height: innerHeight }, window);
  return answer;
})
