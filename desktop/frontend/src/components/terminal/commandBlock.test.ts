// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { Terminal } from "@xterm/xterm";
import { scanCommands } from "./commandScan";

async function terminal(rows: string[], cols: number): Promise<Terminal> {
  const term = new Terminal({ cols, rows: 40, allowProposedApi: true });
  await new Promise<void>((resolve) => term.write(rows.join("\r\n"), resolve));
  return term;
}

// What each row of `rows` offers.
async function offered(rows: string[], cols = 100): Promise<string[][]> {
  const term = await terminal(rows, cols);
  return rows.map((_, i) => scanCommands(term.buffer.active, i + 1, cols).map((m) => m.command));
}

describe("a command an agent wrapped", () => {
  // Claude Code wraps its own output: a real newline, then the gutter again.
  const rows = [
    "⏺ Run:",
    "",
    "  docker run --rm -p 3000:3000 -e NODE_ENV=production",
    "  -v /data:/data my-image:latest npm start",
  ];
  const whole = "docker run --rm -p 3000:3000 -e NODE_ENV=production -v /data:/data my-image:latest npm start";

  it("is read whole from any of its rows", async () => {
    expect(await offered(rows, 56)).toEqual([[], [], [whole], [whole]]);
    const term = await terminal(rows, 56);
    expect(scanCommands(term.buffer.active, 4, 56)[0].range).toEqual({ start: { x: 3, y: 3 }, end: { x: 42, y: 4 } });
  });

  it("isn't joined with a row it had room for", async () => {
    expect((await offered(rows, 90))[2]).toEqual(["docker run --rm -p 3000:3000 -e NODE_ENV=production"]);
  });

  it("gets back a word cut at the edge", async () => {
    const cut = ["  curl -fsSL https://example.com/a/very/lon", "  g/path/to/a/script/that/goes/on/install.s", "  h"];
    const url = "curl -fsSL https://example.com/a/very/long/path/to/a/script/that/goes/on/install.sh";
    expect(await offered(cut, 43)).toEqual([[url], [url], [url]]);
  });

  it("isn't offered when the next row could be its tail or another command", async () => {
    expect(await offered(["  docker run --rm -it my-image:latest", "  npm start"], 40)).toEqual([[], []]);
  });

  it("leaves a full row of a command's own output out", async () => {
    expect((await offered(["$ npm run build -- --filter=web", "Building the web app"], 34))[0]).toEqual([
      "npm run build -- --filter=web",
    ]);
  });

  it("stays apart from the label above it", async () => {
    expect((await offered(["  To get it all going, run this:", "  npm install"], 36))[1]).toEqual(["npm install"]);
  });
});

describe("a command over several lines", () => {
  it("carries on after && and |", async () => {
    const rows = ["  cd web &&", "  npm install &&", "  npm run build", "  git status"];
    expect(await offered(rows)).toEqual([["cd web && npm install && npm run build"], [], [], ["git status"]]);
    expect((await offered(["  ps aux |", "  grep node"]))[0]).toEqual(["ps aux | grep node"]);
  });

  it("keeps a heredoc's lines, without the agent's gutter", async () => {
    const rows = ["⏺ cat > notes.txt <<'EOF'", "  A=1", "", "    B=2", "  npm install", "  EOF", "  npm test"];
    const doc = "cat > notes.txt <<'EOF'\nA=1\n\n  B=2\nnpm install\nEOF";
    expect(await offered(rows)).toEqual([[doc], [], [], [], [], [], ["npm test"]]);
  });

  it("keeps the lines of a quote", async () => {
    const rows = ['  git commit -m "Fix the login', "", "  The cookie was dropped.", "", '  Co-Authored-By: Al <al@example.com>"'];
    expect((await offered(rows))[0]).toEqual([
      'git commit -m "Fix the login\n\nThe cookie was dropped.\n\nCo-Authored-By: Al <al@example.com>"',
    ]);
  });

  it("drops the gutter from a quote continued with a backslash", async () => {
    expect((await offered(['  echo "one \\', '  two"']))[0]).toEqual(['echo "one two"']);
  });

  it("doesn't take a prompt's command for a heredoc's line", async () => {
    expect((await offered(["$ cat <<EOF", "> a", "> EOF", "a", "$ git status"]))[4]).toEqual(["git status"]);
  });

  it("isn't offered without its end", async () => {
    expect(await offered(["  cat > notes.txt <<EOF", "  A=1", "  npm install"])).toEqual([[], [], []]);
    expect((await offered(['  git commit -m "Fix login', "", "⏺ Done"]))[0]).toEqual([]);
    expect((await offered(["  npm install &&", "", "  Done"]))[0]).toEqual([]);
  });

  it("isn't offered when a break that counts may be the agent's", async () => {
    const heredoc = ["  cat > a.txt <<EOF", "  one line that fills the row", "  or two of them", "  EOF"];
    expect((await offered(heredoc, 32))[0]).toEqual([]);
    expect((await offered(heredoc, 60))[0]).toHaveLength(1);
    expect((await offered(['  python3 -c "import json, sys', '  print(sys.argv)"'], 34))[0]).toEqual([]);
  });

  it("offers no piece of itself from a row in the middle", async () => {
    const rows = ["  cd web &&", "  \x1b[94mnpm install\x1b[39m &&", "  \x1b[94mnpm run build\x1b[39m"];
    expect((await offered(rows)).slice(1)).toEqual([[], []]);
  });
});
