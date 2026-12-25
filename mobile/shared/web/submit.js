// Sends a composed message into the terminal as the desktop composer does
// (deliverInput.ts): wrapped in bracketed-paste markers when the running program
// enabled them, so newlines are pasted content, not executed, with ESC neutralized
// so the body can't break out of the paste, then an Enter of its own. One glued to
// the paste, or read together with it, is taken as part of the message.
const LpmSubmit = (() => {
  const QUIET_MS = 100, SETTLE_MS = 1500, POLL_MS = 20;
  // How long, on a busy computer, an agent may take to start, Claude to draw a
  // message in its box, and to take its Enter while it loads.
  const START_MS = 30000, BOX_MS = 10000, TAKES_MS = 30000;
  // How long the box may be missing before a panel is taken to be in its place.
  const PANEL_MS = 1500, STEADY_MS = 400;
  // A message the box doesn't show this long after the terminal went quiet isn't
  // going to: an older Mac doesn't tell its size, and the box can't be read then.
  const UNSEEN_MS = 1000;
  // An Enter that did nothing for this long, and twice as long as the message took
  // to show on this phone, was swallowed.
  const ENTER_MS = 500;
  // What clears an agent's box for a message, as clearAgentBox.ts does: out of
  // Claude's detailed view, a draft set aside until the next message is sent
  // (Claude) or put in the history, where ↑ finds it (Codex), and out of shell mode,
  // where a message would run as a command. On an empty box PUT_AWAY would stop
  // Codex's turn, so the hint it shows under one is checked too.
  const DETAILED_VIEW = /\bctrl\+o to toggle\b/i, CODEX_EMPTY = /\? for shortcuts/;
  const LEAVE_VIEW = '\x0f', SET_ASIDE = '\x13', PUT_AWAY = '\x03', LEAVE_SHELL = '\x7f', CLEAR_MS = 1000;
  const MARKS_PASTES = ['claude', 'codex', 'opencode'];

  const RULE = /^\s*[─━]{20,}\s*$/;
  const NAMED_RULE = /^\s*[─━]{2,} \S.*? [─━]+\s*$/;
  const BOX = /^[❯›!#]/;
  const CODEX_BOX = /^›(?:\s|$)/;
  const LEAVES = /\besc (?:to )?(close|cancel|exit|(?:go )?back)\b/i, HINT_ROWS = 2;
  // The top of a panel, whose hint is out of sight in one taller than the screen.
  const EDGE = /^\s*▔{20,}\s*$/;

  // The screen, a wrapped line as one row, with faint text blanked out if asked to.
  const screenRows = (term, blanksDim) => {
    const buf = term.buffer.active, cell = buf.getNullCell(), rows = [];
    for (let y = buf.baseY; y < buf.baseY + term.rows; y++) {
      const line = buf.getLine(y);
      let text = '';
      for (let x = 0; x < (line?.length ?? 0); x++) {
        const at = line.getCell(x, cell);
        if (at?.getWidth()) text += blanksDim && at.isDim() ? ' '.repeat(at.getWidth()) : at.getChars() || ' ';
      }
      text = text.trimEnd();
      if (line?.isWrapped && rows.length) rows[rows.length - 1] += text;
      else rows.push(text);
    }
    return rows;
  };

  // The first row of what's typed in Claude's input box, "" when it's empty and null
  // when no box is up, as inputBox.ts reads it: the suggestion Claude draws faint in
  // an empty box isn't text anyone typed there.
  const boxRow = term => {
    const rows = screenRows(term, true);
    const rules = rows.flatMap((row, i) => RULE.test(row) || NAMED_RULE.test(row) ? [i] : []);
    const row = rules.length < 2 ? undefined : rows[rules[rules.length - 2] + 1];
    return row !== undefined && BOX.test(row) ? row : null;
  };
  const typedInBox = term => boxRow(term)?.slice(1).trim() ?? null;

  // The same for Codex's box, bare of the placeholder Codex shows in an empty one.
  const codexRow = term => {
    const drawn = screenRows(term, false), at = drawn.findLastIndex(row => /^[›!](?:\s|$)/.test(row));
    if (at < 0 || LEAVES.test(drawn.filter(row => row.trim()).slice(-HINT_ROWS).join(' '))) return null;
    if (drawn.slice(at + 1).some(row => CODEX_EMPTY.test(row))) return drawn[at][0];
    return screenRows(term, true)[at] || drawn[at][0];
  };

  const inTheWay = (term, agent) => {
    const codex = agent === 'codex', row = codex ? codexRow(term) : boxRow(term);
    if (row === null) return !codex && screenRows(term, false).some(r => DETAILED_VIEW.test(r)) ? LEAVE_VIEW : null;
    if (row.slice(1).trim()) return codex ? PUT_AWAY : SET_ASIDE;
    return row.startsWith('!') ? LEAVE_SHELL : null;
  };

  // What Esc does to the panel a command opened in the agent's terminal, in place of
  // its input box, as heldFromPanel.ts reads it: null without one.
  const panelEsc = (term, agent) => {
    if (agent !== 'claude' && agent !== 'codex') return null;
    if (agent === 'claude' && typedInBox(term) !== null) return null;
    const rows = screenRows(term, false).filter(row => row.trim());
    const leaves = LEAVES.exec(rows.slice(-HINT_ROWS).join(' '))?.[1].toLowerCase();
    if (leaves) return leaves;
    if (agent === 'codex' && rows.some(row => CODEX_BOX.test(row))) return null;
    return rows.some(row => EDGE.test(row)) ? 'close' : null;
  };

  const until = (done, ceiling) => new Promise(resolve => {
    const from = performance.now();
    const check = () => {
      if (done()) resolve(true);
      else if (performance.now() - from >= ceiling) resolve(false);
      else setTimeout(check, POLL_MS);
    };
    check();
  });

  // An older Mac replays only the end of a long output, without the modes an agent
  // turned on at its start. One this screen was never told about counts as on.
  const PASTES = 2004, FOCUS = 1004;
  const told = new WeakMap();
  const watchModes = term => {
    const modes = new Set();
    told.set(term, modes);
    const note = params => { params.flat().forEach(mode => modes.add(mode)); return false; };
    term.parser.registerCsiHandler({ prefix: '?', final: 'h' }, note);
    term.parser.registerCsiHandler({ prefix: '?', final: 'l' }, note);
    term.parser.registerEscHandler({ final: 'c' }, () => { modes.clear(); return false; });
  };
  const untold = (term, mode) => told.has(term) && !told.get(term).has(mode);
  const marksPastes = (term, agent) =>
    term.modes.bracketedPasteMode || (MARKS_PASTES.includes(agent) && untold(term, PASTES));

  // An agent has focus reports on for as long as it runs. Once it quits, its box is
  // only what it left on the screen, and keys go to the shell.
  const reportsFocus = term => term.modes.sendFocusMode || untold(term, FOCUS);

  // Holds a message for an agent still starting, which drops what's typed. False
  // when it didn't come up: the shell would run the message.
  const agentUp = async (term, agent, quiet) => {
    if (!MARKS_PASTES.includes(agent)) return true;
    const claude = agent === 'claude', from = performance.now();
    let starting = false, since = from;
    const up = await until(() => {
      const now = performance.now();
      if (!marksPastes(term, agent)) { starting = true; since = now; return false; }
      if (claude) return typedInBox(term) !== null || (!starting && now - since >= PANEL_MS);
      return !starting || now - since >= STEADY_MS;
    }, START_MS);
    if (up && starting) await until(quiet, SETTLE_MS);
    return up;
  };

  const clearBox = async (term, agent, input) => {
    if (!reportsFocus(term)) return true;
    const next = () => inTheWay(term, agent);
    const tried = new Set(), covered = next() === LEAVE_VIEW;
    for (let key = next(); key && !tried.has(key); key = next()) {
      const pressed = key;
      tried.add(pressed);
      input(pressed);
      await until(() => next() !== pressed && (pressed !== LEAVE_VIEW || boxRow(term) !== null), CLEAR_MS);
    }
    // The view just left may have covered a question.
    return !covered || boxRow(term) !== null;
  };

  // `lastOutputAt` tells when the terminal last drew. A message for a terminal nobody
  // sees here (`covered`) stays out of a panel open in it, which would take it as keys:
  // what Esc does there comes back instead. So does "quit" for an agent that has
  // `ended`, unless it runs again, or that never came up: the shell would run the
  // message as a command. In a terminal on screen it waits at the shell's prompt, on
  // one line where the shell would take each line break as Enter.
  const submit = async (term, text, agent, input, lastOutputAt, covered, ended) => {
    if (covered && ended && !await until(() => term.modes.sendFocusMode, PANEL_MS)) return 'quit';
    const quiet = () => performance.now() - lastOutputAt() >= QUIET_MS;
    const up = await agentUp(term, agent, quiet);
    if (covered && !await until(() => !panelEsc(term, agent), PANEL_MS)) return panelEsc(term, agent);
    if (covered && !up && !term.modes.sendFocusMode) return 'quit';
    const body = text.replace(/\r?\n/g, '\r');
    if (!marksPastes(term, agent)) { input(up ? body + '\r' : body.replace(/\r/g, ' ')); return; }
    const box = () => agent === 'claude' && reportsFocus(term) ? typedInBox(term) : null;
    if ((agent === 'claude' || agent === 'codex') && !await clearBox(term, agent, input)) return;
    const before = box(), sentAt = performance.now();
    // Claude takes a "\" right before Enter as a line break.
    const shut = agent === 'claude' && body.endsWith('\\') ? ' ' : '';
    input('\x1b[200~' + body.replace(/\x1b/g, '␛') + shut + '\x1b[201~');
    if (!up) return;
    const unseen = () => lastOutputAt() >= sentAt && performance.now() - lastOutputAt() >= UNSEEN_MS;
    const shown = before === ''
      ? await until(() => box() !== '' || unseen(), BOX_MS) && box() !== ''
      : await until(() => lastOutputAt() >= sentAt, SETTLE_MS);
    const lag = performance.now() - sentAt;
    await until(quiet, SETTLE_MS);
    // Claude takes no Enter until it has loaded, so it goes again while the box still
    // holds the message, and never otherwise: a question that came up would take it
    // as an answer.
    const enterAt = performance.now();
    for (;;) {
      const held = box();
      input('\r');
      if (!held || !shown) return;
      if (await until(() => box() !== held, ENTER_MS + 2 * lag)) return;
      if (performance.now() - enterAt >= TAKES_MS) return;
      await until(quiet, SETTLE_MS);
    }
  };
  submit.watchModes = watchModes;
  return submit;
})();
