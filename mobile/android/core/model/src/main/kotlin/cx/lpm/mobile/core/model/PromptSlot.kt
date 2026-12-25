package cx.lpm.mobile.core.model

/**
 * How an agent CLI reads its command line: the flags by what follows each (nothing, one
 * value, every word up to the next flag, the prompt itself), the words that lead to a
 * prompt of their own (`codex exec "…"`), and those that carry on a conversation. A flag
 * not listed may take anything after it. Mirrors the desktop's AGENT_FLAGS.
 */
private class AgentFlags(
    alone: String,
    one: String,
    several: String,
    prompt: String = "",
    promptWords: String = "",
    sessionWords: String = ""
) {
    val alone = alone.split(' ')
    val one = one.split(' ')
    val several = several.split(' ')
    val prompt = prompt.split(' ')
    val promptWords = promptWords.split(' ')
    val sessionWords = sessionWords.split(' ')
}

private val AGENT_FLAGS = mapOf(
    "claude" to AgentFlags(
        alone = "--allow-dangerously-skip-permissions --chrome --dangerously-skip-permissions " +
            "--disable-slash-commands --ide --no-chrome --strict-mcp-config --verbose -p --print " +
            "-c --continue --fork-session --bare --brief --safe-mode --restricted " +
            "--ax-screen-reader --no-session-persistence --include-partial-messages " +
            "--include-hook-events --replay-user-messages",
        one = "--agent --agents --append-system-prompt --effort --fallback-model --model " +
            "--permission-mode --plugin-dir --setting-sources --settings --system-prompt " +
            "--session-id -r --resume -n --name --output-format --input-format --json-schema " +
            "--max-turns --max-budget-usd --debug-file --permission-prompt-tool --plugin-url",
        several = "--add-dir --allowed-tools --allowedTools --disallowed-tools " +
            "--disallowedTools --mcp-config --tools",
        sessionWords = "resume"
    ),
    "codex" to AgentFlags(
        alone = "--full-auto --dangerously-bypass-approvals-and-sandbox " +
            "--dangerously-bypass-hook-trust --yolo --approve-for-me --search --oss --last " +
            "--all --no-alt-screen --strict-config --worktree --json --ephemeral " +
            "--skip-git-repo-check",
        one = "-c --config -m --model -p --profile -s --sandbox -a --ask-for-approval -C --cd " +
            "--add-dir --enable --disable --local-provider --output-schema -o " +
            "--output-last-message --color",
        several = "-i --image",
        promptWords = "exec e review",
        sessionWords = "resume fork"
    ),
    "gemini" to AgentFlags(
        alone = "-y --yolo -d --debug -s --sandbox --checkpointing --screen-reader --skip-trust",
        one = "-m --model -r --resume --approval-mode -o --output-format --session-id " +
            "--session-file",
        several = "-e --extensions --include-directories --policy --allowed-tools " +
            "--allowed-mcp-server-names",
        prompt = "-p --prompt -i --prompt-interactive"
    ),
    "opencode" to AgentFlags(
        alone = "-c --continue --auto --fork --thinking --print-logs --standalone",
        one = "-m --model -s --session --agent --port --hostname --log-level --server --format " +
            "--title",
        several = "-f --file",
        prompt = "--prompt",
        promptWords = "run"
    )
)

private enum class Taking { Nothing, One, Several, Prompt, Unknown }

private enum class Reads { Prompt, Folder, Session }

private val ONE_QUOTED = Regex(
    """"(?:[^"\\]|\\.)*"|'[^']*'(?:\\''[^']*')*""",
    RegexOption.DOT_MATCHES_ALL
)
private val SUBSTITUTED =
    Regex("""^"(?:[^\\]|\\.)*?(?:\$\(|`)""", RegexOption.DOT_MATCHES_ALL)
private val SLASH_COMMAND = Regex("""/[\w:-]+""")
private val FOLDER = Regex("""^["'.~]|/""")
private val SCRIPTED = Regex("""[|<>()`\n]""")

private val String.hasQuote: Boolean get() = any { it == '"' || it == '\'' }

/** One quoted string or a slash command: words the agent would take as its task. */
private val String.isTask: Boolean
    get() = if (ONE_QUOTED.matches(this)) {
        !SUBSTITUTED.containsMatchIn(this)
    } else {
        SLASH_COMMAND.matches(this)
    }

/**
 * Whether a prompt can be handed to the [agent] that [cmd] starts, in place of a task the
 * command brings of its own: not when that task can't be told apart from the rest with
 * certainty (a pipe, a script, several quoted parts, `$(…)`). Mirrors the desktop's promptSlot.
 */
fun takesPrompt(cmd: String, agent: String): Boolean {
    val flags = AGENT_FLAGS[agent] ?: return false
    val (before, words) = agentWords(cmd, agent) ?: return false
    if (before.withoutQuoted().hasQuote) return false
    val tasks = ownTasks(words, flags, folder = agent == "opencode") ?: return false
    return tasks == 0 || !SCRIPTED.containsMatchIn(before.withoutQuoted())
}

/**
 * How many tasks the [words] after an agent's name bring it: none, one, or null when they
 * can't be told.
 */
private fun ownTasks(words: List<String>, flags: AgentFlags, folder: Boolean): Int? {
    var tasks = 0
    var taking = Taking.Nothing
    var reads = if (folder) Reads.Folder else Reads.Prompt
    var first = true
    var flagsOver = false
    for (word in words) {
        if (taking == Taking.One) {
            taking = Taking.Nothing
        } else if (!flagsOver && word.startsWith("-")) {
            if (taking == Taking.Prompt || word == "-") return null
            val name = word.substringBefore('=')
            val value = word.substringAfter('=', "").takeIf { '=' in word }
            val prompt = name in flags.prompt
            flagsOver = word == "--"
            taking = when {
                value != null || flagsOver || name in flags.alone -> Taking.Nothing
                prompt -> Taking.Prompt
                name in flags.one -> Taking.One
                name in flags.several -> Taking.Several
                else -> Taking.Unknown
            }
            if (value != null && prompt) {
                if (value.hasQuote && !value.isTask) return null
                tasks++
            }
        } else if (taking == Taking.Prompt) {
            if (word.hasQuote && !word.isTask) return null
            tasks++
            taking = Taking.Nothing
        } else if (taking == Taking.Several) {
            continue
        } else if (taking == Taking.Unknown) {
            if (word.hasQuote) return null
        } else {
            val leads = first
            first = false
            if (leads && word in flags.promptWords) {
                reads = Reads.Prompt
                first = true
            } else if (leads && word in flags.sessionWords) {
                reads = Reads.Session
            } else if (reads == Reads.Prompt && word.isTask) {
                tasks++
            } else if (reads == Reads.Session) {
                if (word.hasQuote) return null
            } else if (reads != Reads.Folder || !leads || !FOLDER.containsMatchIn(word)) {
                return null
            }
        }
    }
    return tasks.takeIf { it == 0 || (it == 1 && taking != Taking.Prompt) }
}
