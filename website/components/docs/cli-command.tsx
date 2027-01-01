import Link from "next/link";
import { CODE } from "@/components/prose";
import cli from "@/lib/cli-reference.json";
import { docsPath } from "@/lib/docs-path";

export const cliCommandId = (name: string): string => `lpm-${name}`;

const COMMANDS = new Set(cli.commands.map(({ name }) => name));

// An lpm command a guide names, such as "lpm worktree", linked to its section
// of the CLI page. One that section doesn't exist for fails the build.
export function CliCommand({
  children,
  className = CODE,
}: {
  children: string;
  className?: string;
}) {
  const name = children.trim().split(/\s+/)[1];
  if (!COMMANDS.has(name)) {
    throw new Error(`"${children}" has no section on the CLI page: lib/cli-reference.json lists no "${name}"`);
  }
  return (
    <Link
      href={`${docsPath("cli")}#${cliCommandId(name)}`}
      className="underline decoration-gray-400 decoration-1 underline-offset-4 transition-colors hover:decoration-current dark:decoration-gray-500"
    >
      <code className={className}>{children}</code>
    </Link>
  );
}
