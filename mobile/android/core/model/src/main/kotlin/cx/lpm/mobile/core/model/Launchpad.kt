package cx.lpm.mobile.core.model

/**
 * Something a new tab can start with its prompt, as the desktop's empty project offers
 * it: a project action that opens an agent (and the split button or menu it sits in),
 * or a bare agent when the project has none.
 */
data class LaunchpadOption(
    val id: String,
    val label: String,
    val agent: String,
    val action: Action? = null,
    val group: Action? = null
) {
    val emoji: String get() = action?.emoji.orEmpty()

    /** Whether a prompt can be handed to its agent. */
    val takesTask: Boolean get() = action?.let { takesPrompt(it.cmd, agent) } ?: true

    /** Whether it starts its agent by name, so a computer that doesn't have the agent can't. */
    val startsByName: Boolean get() = action?.let { startsByName(it.cmd, agent) } ?: true

    /** How a plain-text menu row names it, so variants sharing a label stay apart. */
    val menuTitle: String get() = if (emoji.isEmpty()) label else "$emoji $label"
}

/**
 * One entry of the New Tab sheet's Start list: a single option, or a header split
 * button or menu holding several.
 */
data class LaunchpadTab(
    val id: String,
    val label: String,
    val options: List<LaunchpadOption>,
    /** What the entry itself picks; null for a menu, which only opens. */
    val primary: LaunchpadOption?,
    val emoji: String = ""
)

/**
 * The project's actions that open one of [agents], split buttons and menus kept whole
 * with only their agent items, each split led by the item its button runs ([lastUsed]
 * names a `last-used` group's). The bare agents when the project has none.
 * [skipOwnTasks] leaves out the actions that start their agent on a task of their own, and
 * those a prompt can't be handed to, for a prompt that is the task. Mirrors the desktop's
 * launchpadTabs.
 */
fun launchpadTabs(
    actions: List<Action>,
    agents: List<AgentOption>,
    skipOwnTasks: Boolean = false,
    lastUsed: (group: String) -> String? = { null }
): List<LaunchpadTab> {
    val ids = agents.map { it.id }
    fun option(action: Action, group: Action? = null): LaunchpadOption? {
        if (action.type != "terminal") return null
        val agent = agentCli(action.cmd, ids) ?: return null
        if (skipOwnTasks && (action.startsOwnTask(agent) || !takesPrompt(action.cmd, agent))) {
            return null
        }
        return LaunchpadOption(action.name, action.label, agent, action, group)
    }
    fun descendants(actions: List<Action>): List<Action> =
        actions.flatMap { listOf(it) + descendants(it.children) }

    val tabs = actions.mapNotNull { action ->
        val own = option(action)
        val children = descendants(action.children).mapNotNull { option(it, action) }
        if (children.isEmpty()) {
            return@mapNotNull own?.let {
                LaunchpadTab(it.id, it.label, listOf(it), it)
            }
        }
        val options = listOfNotNull(own) + children
        val lead = action.primaryChild(lastUsed(action.name))
        val primary = options.firstOrNull { it.id == lead?.name }
            ?: options.firstOrNull()?.takeIf { lead != null || action.cmd.isNotEmpty() }
        LaunchpadTab(action.name, action.label, options, primary, action.emoji)
    }
    if (tabs.isNotEmpty()) return tabs
    return agents.map {
        val bare = LaunchpadOption(it.id, it.label, it.id)
        LaunchpadTab(bare.id, bare.label, listOf(bare), bare)
    }
}

private val COMMAND_WORD = Regex("""[^\s;&|]+""")
private val PROGRAM_EXTENSION = Regex("""\.(exe|cmd|bat)$""", RegexOption.IGNORE_CASE)

/**
 * The agent [cmd] starts: the first command word naming one of [agents] by its file
 * name (`/usr/local/bin/claude`, `codex.exe`). Mirrors the desktop's detectAICLI.
 */
fun agentCli(cmd: String, agents: List<String>): String? = COMMAND_WORD.findAll(cmd)
    .map { programName(it.value) }
    .firstOrNull { it in agents }

private val STARTS_COMMAND = Regex("""(^|[;&|])\s*(\w+=\S*\s+)*$""")

/**
 * Whether [cmd] starts [agent] by its name alone, so a computer without it can't: a path to
 * it, or something like npx, finds it another way. Mirrors the desktop's runsBareAgent.
 */
fun startsByName(cmd: String, agent: String): Boolean {
    val start = COMMAND_WORD.findAll(cmd).firstOrNull { programName(it.value) == agent }
    return start?.value == agent && STARTS_COMMAND.containsMatchIn(cmd.take(start.range.first))
}

private fun programName(word: String): String {
    val name = word.split('/', '\\').lastOrNull { it.isNotEmpty() } ?: word
    return name.replace(PROGRAM_EXTENSION, "")
}

private val SHELL_WORD = Regex("""(?:[^\s;&|"'\\]|\\.|"(?:[^"\\]|\\.)*"|'[^']*')+|[;&|]+""")
private val QUOTED_TASK = Regex("""^(["']).*\s.*\1$""", RegexOption.DOT_MATCHES_ALL)

private val QUOTED = Regex(""""(?:[^"\\]|\\.)*"|'[^']*'""", RegexOption.DOT_MATCHES_ALL)

/** The command with its quoted parts taken out. */
internal fun String.withoutQuoted(): String = replace(QUOTED, "")

/**
 * [cmd] up to and with the word that starts [agent], and the words after it; null when they
 * aren't one plain command: an operator, a second line, or a quote nothing closes.
 */
internal fun agentWords(cmd: String, agent: String): Pair<String, List<String>>? {
    val start = COMMAND_WORD.findAll(cmd).firstOrNull { programName(it.value) == agent }
        ?: return null
    val words = mutableListOf<String>()
    var at = start.range.last + 1
    for (word in SHELL_WORD.findAll(cmd, at)) {
        val gap = cmd.substring(at, word.range.first)
        if (gap.any { !it.isWhitespace() || it == '\n' }) return null
        if (word.value.withoutQuoted().any { it in ";&|<>()`" }) return null
        words += word.value
        at = word.range.last + 1
    }
    if (cmd.substring(at).isNotBlank()) return null
    return cmd.substring(0, start.range.last + 1) to words
}

/**
 * The [agent] this action opens starts on a task of its own: a saved prompt, or a
 * quoted multi-word argument after the agent's command word that isn't a flag's value
 * (`claude "Review my changes"`). Mirrors the desktop's startsOwnTask.
 */
fun Action.startsOwnTask(agent: String): Boolean {
    if (prompt.isNotBlank()) return true
    val word =
        COMMAND_WORD.findAll(cmd).firstOrNull { programName(it.value) == agent } ?: return false
    val words = SHELL_WORD.findAll(cmd.substring(word.range.last + 1)).map { it.value }.toList()
    words.forEachIndexed { i, w ->
        if (w.first() in ";&|") return false
        if (QUOTED_TASK.matches(w) && words.getOrNull(i - 1)?.startsWith("-") != true) return true
    }
    return false
}
