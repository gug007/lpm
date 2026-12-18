import { createInterface } from "node:readline";

// The line to the app (src-tauri/src/headless/page.rs): one JSON object a line,
// stdin down and stdout up. Nothing else may write to stdout, so the page's
// console goes to stderr, which the app passes on to its own log.
export type Message = Record<string, unknown>;

export function send(message: Message): void {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

export function listen(heard: (message: Message) => void, ended: () => void): void {
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  lines.on("line", (line) => {
    let message: Message;
    try {
      message = JSON.parse(line) as Message;
    } catch {
      console.error(`page: not a message: ${line.slice(0, 200)}`);
      return;
    }
    heard(message);
  });
  lines.on("close", ended);
}

export function quietStdout(): void {
  globalThis.console = new console.Console({ stdout: process.stderr, stderr: process.stderr });
  process.stdout.on("error", () => process.exit(0));
}
