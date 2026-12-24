// The signs agents write in color that a phone would draw as emoji buttons, losing
// the color that says how a step went (Claude Code's ⏺ is green once a tool worked,
// red when it failed), or as an empty box. iOS has the Mac's text form of them and
// only needs asking for it; Android has none, so close shapes stand in there.
(function () {
  const asText = s => s + '\uFE0E';
  const signs = /Android/.test(navigator.userAgent)
    ? new Map([['⏺', '●'], ['⏹', '■'], ['⏸', '॥'], ['⏵', '▶']])
    : new Map(['⏺', '⏹', '⏸', 'ℹ'].map(s => [s, asText(s)]));

  // The renderer draws every cell through here. The terminal keeps the sign itself,
  // so what is selected, copied or found stays as the agent wrote it.
  const canvas = CanvasRenderingContext2D.prototype;
  const draw = canvas.fillText;
  canvas.fillText = function (text, ...at) { return draw.call(this, signs.get(text) ?? text, ...at); };
})();
