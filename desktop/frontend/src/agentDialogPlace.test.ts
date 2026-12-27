import { describe, expect, it, vi } from "vitest";
import { parseAgentDialog, sameDialog } from "./agentDialog";
import { commandPurpose } from "./agentDialogAbout";
import { sameScreen } from "./agentDialogScreen";

vi.mock("./components/InteractivePane", () => ({ interactivePaneOutputAt: () => 0, interactiveSessions: new Map() }));
vi.mock("./components/terminal/unfoldDialog", () => ({ unfoldDialog: vi.fn() }));
vi.mock("./terminal-io", () => ({ sendTerminalInput: vi.fn() }));

const COLS = 110;
const SOLID = "─".repeat(COLS);
const DASHED = "╌".repeat(COLS);

// Captured from the real CLI (2.1.358), three fetches sent off at once.
const fetchOf = (place: string) => [
  "⏺ Fetch(https://c.example.net/z)",
  SOLID,
  ` Fetch${place.padStart(103)}`,
  " Claude wants to fetch content from a.example.com",
  DASHED,
  " url: https://a.example.com/x",
  " prompt: Read it",
  DASHED,
  " Do you want to allow Claude to fetch this content?",
  " ❯ 1. Yes",
  "   2. Yes, and don't ask again for a.example.com",
  "   3. No, and tell Claude what to do differently",
  " enter to confirm · esc to cancel",
];

describe("a prompt's place among those waiting", () => {
  it("is read off its top row, and only there", () => {
    const first = parseAgentDialog(fetchOf("1 of 3"), COLS)!;
    expect(first.place).toBe("1 of 3");
    expect(first.details[0]).toBe("Fetch");
    expect(parseAgentDialog(fetchOf(""), COLS)!.place).toBeUndefined();
    const inBody = fetchOf("");
    inBody[6] = " prompt: Read page    2 of 9";
    expect(parseAgentDialog(inBody, COLS)!.place).toBeUndefined();
  });

  it("draws the card again when it moves on, for the same question", () => {
    const [first, second] = ["1 of 3", "2 of 3"].map((place) => parseAgentDialog(fetchOf(place), COLS)!);
    expect(sameScreen(first, second)).toBe(false);
    expect(sameDialog(first, second)).toBe(true);
  });
});

it("joins what a command is for where the screen wrapped it", () => {
  const dialog = parseAgentDialog(
    [
      "─".repeat(44),
      " Bash command",
      " Clear the build cache and then build the",
      " site for production",
      "╌".repeat(44),
      " npm run build",
      "╌".repeat(44),
      " Do you want to proceed?",
      " ❯ 1. Yes",
      "   2. No",
      " esc to cancel",
    ],
    44,
  )!;
  expect(dialog.details).toEqual(["Bash command", "Clear the build cache and then build the site for production", "npm run build"]);
  expect(commandPurpose(dialog)).toBe("Clear the build cache and then build the site for production");
});
