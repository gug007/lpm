import { Check, Minus, X } from "lucide-react";
import { SectionHeader } from "@/components/section-header";

type Cell = boolean | "partial" | string;

type Row = {
  label: string;
  cells: [Cell, Cell, Cell, Cell, Cell];
};

const COLUMNS = [
  { name: "git worktree", sub: "raw Git", mono: true },
  { name: "claude --worktree", sub: "Claude Code", mono: true },
  { name: "Codex worktrees", sub: "ChatGPT desktop app", mono: false },
  { name: "lpm Worktree", sub: "lpm", mono: false },
  { name: "lpm Duplicate", sub: "lpm", mono: false },
];

const ROWS: Row[] = [
  {
    label: "Isolated working directory",
    cells: [true, true, true, true, true],
  },
  {
    label: "Git repository",
    cells: ["shared", "shared", "shared", "shared", "independent"],
  },
  {
    label: "Created and removed for you",
    cells: [false, true, true, true, true],
  },
  {
    label: "Carries .env and other ignored files",
    cells: [false, ".worktreeinclude", ".worktreeinclude", ".env and keys; pick others", true],
  },
  {
    label: "Carries installed dependencies",
    cells: [false, false, "setup script", "install", true],
  },
  {
    label: "Starts from your uncommitted work",
    cells: [false, false, false, false, true],
  },
  {
    label: "Two agents on the same branch",
    cells: [false, false, false, false, true],
  },
  {
    label: "Create many at once",
    cells: [false, false, "one per chat", "1–50", "1–50"],
  },
  {
    label: "Queue the same prompt on each",
    cells: [false, false, false, true, true],
  },
  {
    label: "Inherits the project's services and actions",
    cells: [false, false, false, true, true],
  },
  {
    label: "Works with any terminal agent",
    cells: [false, "Claude only", "Codex only", true, true],
  },
  {
    label: "Own ports for each copy",
    cells: [false, false, false, "opt-in", "opt-in"],
  },
  {
    label: "Isolates databases, Docker volumes",
    cells: [false, false, false, false, false],
  },
];

function CellValue({ value }: { value: Cell }) {
  if (value === "partial") {
    return (
      <>
        <Minus
          aria-hidden
          className="mx-auto h-4 w-4 text-gray-500 dark:text-gray-400"
        />
        <span className="sr-only">Partial</span>
      </>
    );
  }
  if (typeof value === "string") {
    return (
      <span className="block text-center text-xs leading-snug text-gray-600 dark:text-gray-400">
        {value}
      </span>
    );
  }
  return value ? (
    <>
      <Check
        aria-hidden
        className="mx-auto h-4 w-4 text-emerald-600 dark:text-emerald-400"
      />
      <span className="sr-only">Yes</span>
    </>
  ) : (
    <>
      <X
        aria-hidden
        className="mx-auto h-4 w-4 text-gray-500 dark:text-gray-400"
      />
      <span className="sr-only">No</span>
    </>
  );
}

function MobileCellValue({ value }: { value: Cell }) {
  if (typeof value === "string" && value !== "partial") {
    return (
      <span className="text-xs leading-snug text-gray-600 dark:text-gray-400">
        {value}
      </span>
    );
  }
  if (value === true) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
        <Check aria-hidden className="h-3.5 w-3.5" />
        Yes
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
        <X aria-hidden className="h-3.5 w-3.5" />
        No
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
      <Minus aria-hidden className="h-3.5 w-3.5" />
      Partial
    </span>
  );
}

export default function IsolationMatrix() {
  return (
    <section id="matrix" className="scroll-mt-20 py-20 sm:py-24">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="Isolation models"
          title="Five ways to isolate a coding agent, compared"
          description="Raw Git, the worktrees Claude Code and Codex create for you, and both lpm primitives, side by side, so you can see exactly where each boundary is drawn."
          className="mb-12"
        />

        <div className="@container relative hidden md:block">
          <div className="overflow-x-auto rounded-2xl border border-gray-200 dark:border-gray-800">
            <table className="w-full min-w-[54rem] text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50/80 dark:border-gray-800 dark:bg-white/[0.025]">
                  <th
                    scope="col"
                    className="sticky left-0 z-20 w-[26%] bg-gray-50 px-5 py-4 text-left font-medium text-gray-500 dark:bg-[#171717] dark:text-gray-400"
                  >
                    Capability
                  </th>
                  {COLUMNS.map((column, index) => (
                    <th
                      key={column.name}
                      scope="col"
                      className={`px-4 py-4 text-center align-bottom ${
                        index === COLUMNS.length - 1
                          ? "bg-emerald-50/60 dark:bg-emerald-400/[0.045]"
                          : ""
                      }`}
                    >
                      <span
                        className={`block text-[13px] font-semibold ${
                          column.mono ? "font-mono" : ""
                        } ${
                          index === COLUMNS.length - 1
                            ? "text-emerald-800 dark:text-emerald-300"
                            : "text-gray-700 dark:text-gray-300"
                        }`}
                      >
                        {column.name}
                      </span>
                      <span className="mt-1 block text-[11px] font-medium uppercase tracking-widest text-gray-500 dark:text-gray-400">
                        {column.sub}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row, rowIndex) => (
                  <tr
                    key={row.label}
                    className={
                      rowIndex < ROWS.length - 1
                        ? "border-b border-gray-200 dark:border-gray-800"
                        : ""
                    }
                  >
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-white px-5 py-4 text-left align-middle font-medium text-gray-800 dark:bg-[#111] dark:text-gray-200"
                    >
                      {row.label}
                    </th>
                    {row.cells.map((cell, cellIndex) => (
                      <td
                        key={COLUMNS[cellIndex].name}
                        className={`px-4 py-4 align-middle ${
                          cellIndex === COLUMNS.length - 1
                            ? "bg-emerald-50/35 dark:bg-emerald-400/[0.025]"
                            : ""
                        }`}
                      >
                        <CellValue value={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-px right-px w-10 rounded-r-[15px] bg-gradient-to-l from-white to-transparent @min-[55rem]:hidden dark:from-[#111]"
          />
        </div>

        <div className="space-y-4 md:hidden">
          {ROWS.map((row) => (
            <article
              key={row.label}
              className="overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800"
            >
              <h3 className="border-b border-gray-200 bg-gray-50/80 px-4 py-3 text-sm font-semibold text-gray-900 dark:border-gray-800 dark:bg-white/[0.025] dark:text-gray-100">
                {row.label}
              </h3>
              <dl className="divide-y divide-gray-100 dark:divide-gray-800">
                {row.cells.every((cell) => cell === row.cells[0]) ? (
                  <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                    <dt className="text-[12px] text-gray-500 dark:text-gray-400">
                      All five
                    </dt>
                    <dd className="shrink-0 text-right">
                      <MobileCellValue value={row.cells[0]} />
                    </dd>
                  </div>
                ) : (
                  row.cells.map((cell, index) => {
                    const isLpmDuplicate = index === COLUMNS.length - 1;
                    return (
                      <div
                        key={COLUMNS[index].name}
                        className={`flex items-center justify-between gap-4 px-4 py-2.5 ${
                          isLpmDuplicate
                            ? "bg-emerald-50/40 dark:bg-emerald-400/[0.03]"
                            : ""
                        }`}
                      >
                        <dt
                          className={`text-[12px] ${
                            COLUMNS[index].mono ? "font-mono" : ""
                          } ${
                            isLpmDuplicate
                              ? "font-semibold text-emerald-800 dark:text-emerald-300"
                              : "text-gray-500 dark:text-gray-400"
                          }`}
                        >
                          {COLUMNS[index].name}
                        </dt>
                        <dd className="shrink-0 text-right">
                          <MobileCellValue value={cell} />
                        </dd>
                      </div>
                    );
                  })
                )}
              </dl>
            </article>
          ))}
        </div>

        <p className="mt-6 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          The last one is worth reading twice. Nothing above namespaces a
          database or forks a Docker volume, including both lpm entries, and
          shared ports and databases are where parallel agents usually collide.
          lpm handles the port half. Its copies can each get their own ports,
          an option that&apos;s off by default and needs commands that read
          $PORT; without it, lpm tells you which process holds a
          declared port when a project starts and can stop it or cancel the
          start.
        </p>
      </div>
    </section>
  );
}
