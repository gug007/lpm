// Copies the lpm CLI's own help into lib/cli-reference.json for /docs/cli:
// every command with its description, usage, subcommands and options. Run it
// with the lpm that ships with the current release on your PATH, or set LPM_BIN
// to a build of cli/, after any change to the CLI's commands or flags.
//
//   node scripts/import-cli-help.mjs
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../lib/cli-reference.json", import.meta.url));
const LPM = process.env.LPM_BIN || "lpm";
// Nearly every command takes these, so the page says so once instead.
const COMMON = new Set(["--json", "-h, --help"]);

const help = (...args) => execFileSync(LPM, [...args, "-h"], { encoding: "utf8" });

// The lines under a heading such as "Commands:", up to the next blank line.
function block(text, heading) {
  const lines = text.split("\n");
  const start = lines.indexOf(`${heading}:`);
  if (start === -1) return [];
  const end = lines.findIndex((line, i) => i > start && line.trim() === "");
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

// "  name   Description", where a description may wrap onto deeper lines.
function entries(lines) {
  const out = [];
  for (const line of lines) {
    const match = /^ {2,6}(\S.*?)(?: {2,}(.*))?$/.exec(line);
    const continued = /^ {7,}\S/.test(line) && out.length > 0;
    if (continued) out[out.length - 1].about += ` ${line.trim()}`;
    else if (match) out.push({ name: match[1].trim(), about: (match[2] ?? "").trim() });
  }
  return out;
}

function command(name) {
  const text = help(name);
  const usage = /^Usage: (.+)$/m.exec(text)?.[1] ?? `lpm ${name}`;
  return {
    name,
    about: text.split("\n")[0].trim(),
    usage,
    subcommands: entries(block(text, "Commands")).filter((sub) => sub.name !== "help"),
    options: entries(block(text, "Options"))
      .filter((option) => !COMMON.has(option.name))
      .map(({ name: flags, about }) => ({ flags, about })),
  };
}

const version = execFileSync(LPM, ["--version"], { encoding: "utf8" }).trim().replace(/^lpm /, "");
const names = entries(block(help(), "Commands"))
  .map((entry) => entry.name.split(/\s/)[0])
  .filter((name) => name !== "help");

writeFileSync(OUT, `${JSON.stringify({ version, commands: names.map(command) }, null, 2)}\n`);
console.log(`Wrote ${names.length} commands from lpm ${version} to ${OUT}`);
