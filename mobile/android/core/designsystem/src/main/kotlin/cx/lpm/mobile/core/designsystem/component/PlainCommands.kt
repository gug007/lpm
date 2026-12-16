package cx.lpm.mobile.core.designsystem.component

/**
 * Whether a block of plain text holds commands (iOS `PlainCommands`), as the desktop's
 * code blocks tell: agents often leave the language off one. It's a session that opens
 * at a "$ " prompt, or a few lines that each start with a known tool and don't read as
 * a sentence or as output.
 */
internal object PlainCommands {
    private val tools = words(
        "npm npx pnpm pnpx yarn bun bunx deno node corepack nvm fnm tsc tsx vite vitest jest",
        "eslint turbo nx prisma drizzle-kit git gh glab docker docker-compose podman kubectl",
        "helm terraform ansible-playbook cargo rustup go python python3 pip pip3 pipx uv uvx",
        "poetry pytest ruby gem bundle rails rake php composer java mvn gradle dotnet swift",
        "xcodebuild xcrun xcodegen pod flutter dart adb make cmake brew apt apt-get dnf yum",
        "pacman winget choco scoop systemctl journalctl launchctl cd ls cat mkdir rm cp mv",
        "chmod chown ln curl wget ssh scp rsync tar unzip grep rg sed awk jq tail source lsof",
        "openssl ffmpeg psql mysql sqlite3 redis-cli mongosh vercel netlify wrangler supabase",
        "firebase flyctl heroku aws gcloud az claude codex gemini opencode lpm"
    )

    /**
     * Bare words a sentence has and a command's arguments don't, and the ones npm opens
     * its own output with.
     */
    private val sentenceWords = words(
        "a an the is are was were be to of and or not it you your this that sure should will",
        "can has have err! error warn notice"
    )

    private const val MAX_LINES = 12
    private val prompt = Regex("""^\$ [^\s\d]""")
    private val quoted = Regex(""""[^"]*"|'[^']*'""")
    private val comment = Regex("""(^|\s+)#.*$""")
    private val assignment = Regex("""^[A-Za-z_]\w*=""")
    private val script = Regex("""^\.\.?/([\w-]+/)*[\w-]+(\.sh)?$""")
    private val version = Regex("""^v?\d[\d.]*$""")
    private val sentenceEnd = Regex("""\w[.!?:,]$""")

    fun reads(code: String): Boolean {
        val text = code.trim()
        if (prompt.containsMatchIn(text)) return true
        val lines = text.split("\n")
        if (lines.size > MAX_LINES) return false
        var found = false
        var continued = false
        for (raw in lines) {
            val line = raw.replace(quoted, "''").replace(comment, "").trim()
            if (!continued && line.isNotEmpty()) {
                if (!isCommand(line)) return false
                found = true
            }
            continued = line.endsWith("\\")
        }
        return found
    }

    private fun isCommand(line: String): Boolean {
        if (sentenceEnd.containsMatchIn(line)) return false
        val words = line.split(" ").dropWhile { it == "sudo" || assignment.containsMatchIn(it) }
        val program = words.firstOrNull() ?: return false
        val args = words.drop(1)
        val isScript = script.matches(program)
        if (args.isEmpty()) return isScript && program.endsWith(".sh")
        // "node 20" lists a version, and a gap after the name lines up a column.
        val listed = args[0].isEmpty() || (args.size == 1 && version.matches(args[0]))
        return (isScript || program in tools) && !listed &&
            args.none { it.lowercase() in sentenceWords }
    }

    private fun words(vararg lines: String): Set<String> = lines.flatMap { it.split(" ") }.toSet()
}
