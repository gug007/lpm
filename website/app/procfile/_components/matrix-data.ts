export type Cell = boolean | string;

export const COLUMNS = ["lpm", "Foreman", "Overmind", "PM2"] as const;

export type MatrixRow = { label: string; cells: [Cell, Cell, Cell, Cell] };

export const ROWS: MatrixRow[] = [
  {
    label: "What it reads",
    cells: [
      "Procfile.dev or Procfile, once, when you add the folder",
      "Procfile, on every start",
      "Procfile, on every start",
      "ecosystem.config.js",
    ],
  },
  {
    label: "Where the output goes",
    cells: [
      "a tab per service, or all side by side",
      "one merged stream",
      "one merged stream, and a tmux window each",
      "log files, and pm2 logs",
    ],
  },
  {
    label: "Restarts one process without the rest",
    cells: [true, false, true, true],
  },
  {
    label: "When one process dies",
    cells: [
      "the others keep running; with restart: on-crash it starts again",
      "the rest stop",
      "the rest stop, unless you pass -c or -r",
      "it is restarted",
    ],
  },
  {
    label: "Runs two of the same process",
    cells: [false, "-m web=2", "-m web=2", "-i 2"],
  },
  {
    label: "Gives each process a PORT",
    cells: [
      "with per-copy ports on; otherwise you write it",
      "from 5000, +100 a line",
      "from 5000, +100 a line",
      "you write it",
    ],
  },
  {
    label: "Loads .env for you",
    cells: [false, true, true, false],
  },
  {
    label: "Start order you can declare",
    cells: ["dependsOn", false, false, false],
  },
  {
    label: "Names what is holding a busy port",
    cells: [true, false, false, false],
  },
  {
    label: "Keeps running after you close the window",
    cells: [true, false, "with -D", true],
  },
  {
    label: "Comes back after a reboot",
    cells: [false, false, false, "pm2 startup"],
  },
  {
    label: "Claude Code or Codex in a tab beside the processes",
    cells: [true, false, false, false],
  },
  {
    label: "Where it runs",
    cells: [
      "macOS; Windows 11 and x64 Linux in beta",
      "macOS, Linux",
      "macOS, Linux, *BSD",
      "macOS, Linux, Windows",
    ],
  },
  {
    label: "What you install first",
    cells: ["nothing; on Windows, Git", "Ruby", "tmux", "Node.js"],
  },
];
