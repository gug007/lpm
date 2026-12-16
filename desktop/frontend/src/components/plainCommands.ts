const TOOLS = new Set(
  (
    "npm npx pnpm pnpx yarn bun bunx deno node corepack nvm fnm tsc tsx vite vitest jest eslint turbo nx prisma drizzle-kit " +
    "git gh glab docker docker-compose podman kubectl helm terraform ansible-playbook " +
    "cargo rustup go python python3 pip pip3 pipx uv uvx poetry pytest ruby gem bundle rails rake php composer " +
    "java mvn gradle dotnet swift xcodebuild xcrun xcodegen pod flutter dart adb make cmake " +
    "brew apt apt-get dnf yum pacman winget choco scoop systemctl journalctl launchctl " +
    "cd ls cat mkdir rm cp mv chmod chown ln curl wget ssh scp rsync tar unzip grep rg sed awk jq tail source lsof openssl ffmpeg " +
    "psql mysql sqlite3 redis-cli mongosh vercel netlify wrangler supabase firebase flyctl heroku aws gcloud az " +
    "claude codex gemini opencode lpm"
  ).split(" "),
);

// Bare words a sentence has and a command's arguments don't, and the ones npm
// opens its own output with.
const SENTENCE_WORDS = new Set(
  (
    "a an the is are was were be to of and or not it you your this that sure should will can has have " +
    "err! error warn notice"
  ).split(" "),
);

const MAX_LINES = 12;
const PROMPT = /^\$ [^\s\d]/;
const QUOTED = /"[^"]*"|'[^']*'/g;
const COMMENT = /(^|\s+)#.*$/;
const ASSIGNMENT = /^[A-Za-z_]\w*=/;
const SCRIPT = /^\.\.?\/(?:[\w-]+\/)*[\w-]+(?:\.sh)?$/;
const VERSION = /^v?\d[\d.]*$/;
const SENTENCE_END = /\w[.!?:,]$/;

function isCommand(line: string): boolean {
  if (SENTENCE_END.test(line)) return false;
  const words = line.split(" ");
  const start = words.findIndex((word) => word !== "sudo" && !ASSIGNMENT.test(word));
  if (start === -1) return false;
  const program = words[start];
  const args = words.slice(start + 1);
  if (args.length === 0) return SCRIPT.test(program) && program.endsWith(".sh");
  if (!TOOLS.has(program) && !SCRIPT.test(program)) return false;
  // "node 20" lists a version, and a gap after the name lines up a column.
  if (args[0] === "" || (args.length === 1 && VERSION.test(args[0]))) return false;
  return !args.some((word) => SENTENCE_WORDS.has(word.toLowerCase()));
}

// Whether a block of plain text holds commands: agents often leave the language
// off one. It's a session that opens at a "$ " prompt, or a few lines that each
// start with a known tool and don't read as a sentence or as output.
export function readsAsCommands(code: string): boolean {
  const text = code.trim();
  if (PROMPT.test(text)) return true;
  const lines = text.split("\n");
  if (lines.length > MAX_LINES) return false;
  let found = false;
  let continued = false;
  for (const raw of lines) {
    const line = raw.replace(QUOTED, "''").replace(COMMENT, "").trim();
    if (!continued && line) {
      if (!isCommand(line)) return false;
      found = true;
    }
    continued = line.endsWith("\\");
  }
  return found;
}
