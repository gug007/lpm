package cx.lpm.mobile.core.model

private const val MOST_USED_ROWS = 5

/** A row's identity: an lpm command and an agent's can share a name in the Mac's reply. */
val SlashCommand.key: String get() = "$source:${scope?.wire.orEmpty()}:$name"

private val byName: Comparator<SlashCommand> = compareBy { it.name.lowercase() }

private val byUse: Comparator<SlashCommand> =
    compareByDescending<SlashCommand> { it.recentRuns }
        .thenByDescending { it.lastRunAt }
        .then(byName)

/**
 * What a lone "/" lists, like the desktop's menu: the commands run most in the last 30
 * days, then every other one A–Z, so nothing depends on who made it.
 */
private fun List<SlashCommand>.browseOrder(): List<SlashCommand> {
    val top = filter { it.recentRuns > 0 }.sortedWith(byUse).take(MOST_USED_ROWS)
    val keys = top.mapTo(HashSet()) { it.key }
    return top.map { it.copy(mostUsed = true) } + filterNot { it.key in keys }.sortedWith(byName)
}

/** How well the row matches a typed fragment, best first; null when it doesn't. */
private fun SlashCommand.matchRank(q: String): Int? {
    val n = name.lowercase()
    return when {
        n == q -> 0
        n.startsWith(q) -> 1
        n.split('-', ':', '_').any { it.startsWith(q) } -> 2
        folder?.lowercase()?.startsWith(q) == true -> 3
        q in n -> 4
        q in description.lowercase() -> 5
        else -> null
    }
}

/**
 * The rows a typed fragment keeps, like the desktop's filter: best match first, and
 * among equal matches the one run most. A lone "/" keeps every row.
 */
fun List<SlashCommand>.matching(fragment: String): List<SlashCommand> {
    val q = fragment.lowercase()
    if (q.isEmpty()) return browseOrder()
    return mapNotNull { c -> c.matchRank(q)?.let { c to it } }
        .sortedWith(
            compareBy<Pair<SlashCommand, Int>> { it.second }
                .thenByDescending { it.first.recentRuns }
                .thenBy { it.first.name.lowercase() }
        )
        .map { it.first }
}

/**
 * A row's tag, like the desktop's menu: a skill's folder (its last level), else its list.
 * The agent's own commands have none, so the tags pick out what the user keeps.
 */
fun SlashCommand.tag(thisProject: String, global: String): String? {
    folder?.substringAfterLast('/')?.takeIf { it.isNotEmpty() }?.let { return it }
    return when (source) {
        SlashCommand.LPM_SOURCE -> if (scope == CommandScope.Project) thisProject else global
        "project" -> thisProject
        "user" -> global
        else -> null
    }
}

/**
 * The skills as "/" rows, the project's own in place of a global one of its name.
 */
fun LpmCommandLists.slashRows(): List<SlashCommand> =
    (project?.commands.orEmpty() + global.commands)
        .distinctBy { it.name.lowercase() }
        .map {
            SlashCommand(
                name = it.name,
                description = it.description,
                argumentHint = it.argumentHint,
                source = SlashCommand.LPM_SOURCE,
                folder = it.folder,
                scope = it.scope,
                recentRuns = it.recentRuns,
                lastRunAt = it.lastRunAt ?: 0
            )
        }

/**
 * The skills a name still being typed fits, when the prompt is nothing but a "/name";
 * null once it's typed.
 */
fun skillMatches(prompt: String, skills: List<SlashCommand>): List<SlashCommand>? {
    if (!prompt.startsWith("/") || prompt.any { it.isWhitespace() }) return null
    return skills.matching(prompt.drop(1))
}

/** What the skill a prompt names asks for, while nothing is given to it. */
fun skillAsks(prompt: String, skills: List<SlashCommand>): String? {
    val text = prompt.trim()
    if (!text.startsWith("/") || text.any { it.isWhitespace() }) return null
    return skills.firstOrNull { it.name.equals(text.drop(1), ignoreCase = true) }
        ?.argumentHint?.takeIf { it.isNotEmpty() }
}
