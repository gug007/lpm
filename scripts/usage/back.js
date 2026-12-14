// The popup's Back, week 2 tab and the table under its chart, drawn from what
// back.mjs adds to the data. popup.html loads it from beside itself and leaves
// both out when it can't.

function backDays(back) {
  return back.days.map((d) => ({ ...d, cap: pct(d.n, d.of), aria: `${fmt(d.n)} of the ${fmt(d.of)} who installed ${d.installed} opened lpm` }));
}

function backFigure(back) {
  const today = back.days.at(-1);
  return today?.current ? pct(today.n, today.of) : "–";
}

function backSaid(back, p) {
  if (p) return `${p.title}: ${fmt(p.n)} of the ${fmt(p.of)} who installed ${p.installed} opened lpm${p.faded ? " · partly counted" : ""}`;
  const [before, now] = back.days.slice(-2);
  if (!now?.current) return "";
  return `${fmt(now.n)} of ${fmt(now.of)} installed ${now.installed} opened lpm today${before ? " · yesterday " + pct(before.n, before.of) : ""}`;
}

// How long the day's computers have had lpm: Sure where their install age
// says so, Maybe where an older lpm sent only the month it was installed.
function longerTable(back, day, today) {
  const at = back.longer[day];
  if (!at) return [];
  const cell = (n, more) => [more && n ? "+" + fmt(n) : fmt(n), n > 0 && h("small", "", (more ? "+" : "") + pct(n, at.total))];
  return [
    h("header", "", h("b", "", today ? `Today’s ${fmt(at.total)} visitors` : `${at.name}: ${fmt(at.total)} visitors`), h("span", "", "how long they’ve had lpm")),
    h("table", {},
      h("thead", {}, h("tr", {}, ["Using lpm", "Sure", "Maybe"].map((name) => h("th", { scope: "col" }, name)))),
      h("tbody", {}, at.rows.map(([sure, most], i) => h("tr", {}, h("th", { scope: "row" }, back.names[i]), h("td", "", cell(sure)), h("td", most > sure ? "" : "none", cell(most - sure, true)))))),
    h("p", "", h("b", "", "Sure:"), " their install age says so. ", h("b", "", "Maybe:"), " an older lpm that sends only the month it was installed."),
  ];
}
