// The commands a terminal's shell ran, as the desktop follows them (commandOutput.ts):
// the shell marks where each one starts (OSC 7703) and how it ended (7704). The last
// one's output can be copied alone. And while the screen, scrolled up, shows the output
// of a command whose own line is out of view, a strip over the top names it, with how
// it ended at the right; a tap on it scrolls to that line.
(function () {
  const KEPT_RUNS = 200;
  const AGENTS = ['claude', 'codex', 'gemini', 'opencode'];
  const alive = m => !!m && !m.isDisposed && m.line >= 0;
  const isAgent = line =>
    line.split(/[\s;&|]+/).some(word => AGENTS.includes(word.replace(/^.*[\\/]/, '').replace(/\.(exe|cmd|bat)$/i, '')));

  function took(ms) {
    const secs = Math.round(ms / 1000);
    if (secs < 60) return secs + 's';
    const mins = Math.floor(secs / 60);
    if (mins < 60) return secs % 60 ? mins + 'm ' + (secs % 60) + 's' : mins + 'm';
    return mins % 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : Math.floor(mins / 60) + 'h';
  }

  // `live` is false while output from before is being replayed: when it ran isn't known.
  function follow(term, live, now = Date.now) {
    let runs = [];
    term.parser.registerOscHandler(7703, text => {
      runs.push({ command: text.trim(), start: term.registerMarker(0), since: live() ? now() : null, cleared: false });
      runs = runs.filter(r => r.code === undefined || alive(r.end)).slice(-KEPT_RUNS);
      return false;
    });
    term.parser.registerOscHandler(7704, code => {
      const run = runs[runs.length - 1];
      if (!run || run.code !== undefined) return false;
      run.code = parseInt(code, 10) || 0;
      run.end = term.registerMarker(term.buffer.active.cursorX > 0 ? 1 : 0);
      if (run.since !== null && live()) run.ms = now() - run.since;
      return false;
    });

    term.parser.registerCsiHandler({ final: 'J' }, ([mode]) => {
      const run = runs[runs.length - 1];
      if (run && run.code === undefined && (mode === 2 || mode === 3)) run.cleared = true;
      return false;
    });

    const typedAt = run => {
      if (!alive(run.start)) return -1;
      let line = run.start.line - 1;
      while (line > 0 && term.buffer.normal.getLine(line)?.isWrapped) line--;
      return line;
    };

    function above() {
      const { active, normal } = term.buffer;
      if (active.type !== 'normal' || normal.viewportY >= normal.baseY) return null;
      const top = normal.viewportY;
      for (let i = runs.length - 1; i >= 0; i--) {
        const run = runs[i], line = typedAt(run), ended = run.code !== undefined;
        if (line === top) return null;
        const over = ended || i < runs.length - 1;
        if (line > top || (line < 0 && over && !alive(run.end))) continue;
        if (ended && top >= run.end.line) return null;
        if (!run.command || isAgent(run.command)) return null;
        return { command: run.command, code: run.code, ms: run.ms, line: Math.max(0, line) };
      }
      return null;
    }

    // A row that runs on into the next keeps its edge blanks: they sit mid-line once
    // the two are joined, but for the cell a wide character left as it wrapped whole.
    function text(from, to) {
      const buf = term.buffer.normal, lines = [];
      for (let y = from; y < to; y++) {
        const row = buf.getLine(y), next = buf.getLine(y + 1);
        if (!row) continue;
        const carried = next?.isWrapped && next.getCell(0)?.getWidth() === 2 && row.getCell(row.length - 1)?.getChars() === '';
        const said = next?.isWrapped ? row.translateToString(false, 0, carried ? row.length - 1 : undefined) : row.translateToString(true);
        if (row.isWrapped && lines.length) lines[lines.length - 1] += said;
        else lines.push(said);
      }
      return lines.join('\n');
    }

    function last() {
      const run = runs[runs.length - 1];
      if (!run?.command || run.code === undefined || !alive(run.end) || isAgent(run.command)) return null;
      const end = run.end.line;
      const start = alive(run.start) ? run.start.line : run.cleared ? Math.min(end, term.buffer.normal.baseY) : 0;
      const output = text(start, end);
      return run.cleared && !output.trim() ? null : { command: run.command, code: run.code, output };
    }

    return { above, last };
  }

  const style = `
    #command-strip { position: absolute; z-index: 5; top: var(--top-inset, 0px); left: 0; right: 0; height: 32px;
      display: flex; align-items: center; gap: 8px; box-sizing: border-box; padding: 0 12px 0 8px; border: 0;
      border-bottom: 1px solid color-mix(in srgb, var(--strip-fg) 30%, var(--strip-bg));
      background: color-mix(in srgb, var(--strip-fg) 9%, var(--strip-bg)); color: var(--strip-fg); text-align: left;
      font: 12px ui-monospace, 'SF Mono', Menlo, Monaco, monospace; -webkit-tap-highlight-color: transparent; }
    #command-strip[hidden] { display: none; }
    #command-strip svg { flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    #command-strip .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #command-strip .end { flex: none; display: flex; align-items: center; gap: 5px; opacity: .8; }`;
  const icon = (size, path, color) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24"${color ? ` style="stroke:${color}"` : ''}><path d="${path}"/></svg>`;

  function create(term, live, post) {
    const { above, last } = follow(term, live);
    document.head.appendChild(document.createElement('style')).textContent = style;
    const strip = document.createElement('button');
    strip.id = 'command-strip';
    strip.type = 'button';
    strip.hidden = true;
    strip.innerHTML = icon(14, 'M12 19V5M5 12l7-7 7 7') + '<span class="name"></span><span class="end"></span>';
    document.body.appendChild(strip);
    const [name, end] = strip.querySelectorAll('span');
    let finding = false, queued = false, shown = '';

    const draw = () => {
      queued = false;
      const at = finding ? null : above();
      const key = at ? [at.command, at.code, at.ms].join('\n') : '';
      if (key === shown) return;
      shown = key;
      strip.hidden = !at;
      if (!at) return;
      const { background, foreground, red, green } = term.options.theme;
      strip.style.setProperty('--strip-bg', background);
      strip.style.setProperty('--strip-fg', foreground);
      strip.setAttribute('aria-label', 'Scroll to ' + at.command);
      name.textContent = at.command;
      const said = [at.code ? 'exit ' + at.code : '', at.ms >= 500 ? took(at.ms) : ''].filter(Boolean).join(', ');
      end.innerHTML = at.code === undefined ? '' : at.code ? icon(13, 'M18 6 6 18M6 6l12 12', red) : icon(13, 'M20 6 9 17l-5-5', green);
      end.append(at.code === undefined ? 'running' : said);
    };
    const queue = () => {
      if (!queued) { queued = true; requestAnimationFrame(draw); }
    };
    term.onScroll(queue);
    term.onResize(queue);
    // Only a strip that's up can go out of date as more is printed.
    term.onWriteParsed(() => { if (shown) queue(); });
    // The last finished command, for the menu's Copy Last Output, once it changes.
    let told = '', changed = false;
    const note = () => { changed = true; return false; };
    term.parser.registerOscHandler(7703, note);
    term.parser.registerOscHandler(7704, note);
    term.parser.registerEscHandler({ final: 'c' }, note);
    term.onWriteParsed(() => {
      if (!changed) return;
      changed = false;
      const command = last()?.command ?? '';
      if (command !== told) { told = command; post('lastCommand', command); }
    });
    strip.addEventListener('click', () => {
      const at = above();
      if (at) term.scrollToLine(at.line);
      queue();
    });
    return {
      lastOutput() {
        const run = last();
        return run ? ('$ ' + run.command + '\n' + run.output).trimEnd() : '';
      },
      finding(on) { finding = on; queue(); },
      recolor() { shown = ''; strip.hidden = true; queue(); },
    };
  }

  window.LpmCommands = { create, follow, AGENTS };
})();
