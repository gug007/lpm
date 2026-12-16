import { describe, expect, it } from "vitest";
import { readsAsCommands } from "./plainCommands";

// The same blocks are in lpm Link's CodeBlockRunTests.swift and ShellCommandTest.kt.
describe("readsAsCommands", () => {
  it.each([
    "pnpm db:apply packages/db/drizzle/0193_new_words.sql",
    "cd web && pnpm install\npnpm dev",
    "npm run dev   # starts the dev server",
    "# install the tools\nbrew install jq\n\nmake build",
    'git commit -m "Fix the login, and add a test."',
    "NODE_ENV=production sudo node server.js",
    "docker run \\\n  -p 80:80 \\\n  nginx",
    "docker build .",
    "cd ..",
    "./gradlew check",
    "./scripts/deploy.sh",
    "$ anything goes\nits output",
  ])("takes commands: %j", (code) => expect(readsAsCommands(code)).toBe(true));

  it.each([
    "",
    "Thanks for the report.",
    "make sure the server is running",
    "go to Settings",
    "docker is not installed",
    "git push failed.",
    "npm ERR! code ELIFECYCLE",
    "npm warn deprecated glob@7",
    "node\npnpm\ndocker",
    "node 20\npnpm 9.1.0",
    "git     version control",
    "pnpm test\n12 passed",
    "./src/auth.ts\n./src/session.ts",
    "# only a note",
    "$ 50 a month",
    "GET /api/users 200",
    Array.from({ length: 13 }, () => "npm test").join("\n"),
  ])("leaves other text: %j", (code) => expect(readsAsCommands(code)).toBe(false));
});
