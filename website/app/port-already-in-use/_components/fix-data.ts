import type { DesktopOs } from "@/lib/downloads";

export type Step = { label: string; command: string };

export type FixWay = { name: string; systems: DesktopOs[]; note: string; steps: Step[] };

export const FIX_ID = "fix";

// For each system, the first way is the one to try first: see what holds the
// port, then stop it.
export const FIX_WAYS: FixWay[] = [
  {
    name: "macOS and Linux",
    systems: ["macos", "linux"],
    note: "Swap 3000 for your port. A process you started yourself needs no sudo.",
    steps: [
      { label: "See what holds the port, and its PID", command: "lsof -nP -iTCP:3000 -sTCP:LISTEN" },
      { label: "Ask it to stop", command: "kill $(lsof -t -iTCP:3000 -sTCP:LISTEN)" },
      { label: "Still there? Force it", command: "kill -9 $(lsof -t -iTCP:3000 -sTCP:LISTEN)" },
    ],
  },
  {
    name: "Linux without lsof",
    systems: ["linux"],
    note: "ss ships with most distributions, fuser with psmisc.",
    steps: [
      { label: "See what holds the port", command: "ss -ltnp 'sport = :3000'" },
      { label: "Stop it", command: "fuser -k 3000/tcp" },
    ],
  },
  {
    name: "Windows (PowerShell)",
    systems: ["windows"],
    note: "In Command Prompt: netstat -ano | findstr :3000, then taskkill /PID <pid> /F.",
    steps: [
      {
        label: "See which process holds the port",
        command:
          "Get-NetTCPConnection -LocalPort 3000 -State Listen | Select-Object OwningProcess",
      },
      {
        label: "Stop it",
        command:
          "Stop-Process -Id (Get-NetTCPConnection -LocalPort 3000 -State Listen).OwningProcess",
      },
    ],
  },
];
