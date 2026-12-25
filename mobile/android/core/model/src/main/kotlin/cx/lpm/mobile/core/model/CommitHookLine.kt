package cx.lpm.mobile.core.model

/**
 * A line the hook panel's folded output shows; a [file] one names the file the lines under
 * it are about.
 */
data class CommitHookLine(val text: String, val file: Boolean = false)

private const val SHOWN_FINDINGS = 6

// lint-staged's and listr's progress rows, and a hook manager's own exit line.
private val NOISE =
    Regex("""^\s*(\[(STARTED|COMPLETED|SKIPPED|SUCCESS|TITLE)]|husky - |hint: )""")
private val FINDING = Regex("""error|warning|✖|×|failed|\d+:\d+""", RegexOption.IGNORE_CASE)

// The check that failed and how much it found, which the headline above the output
// already says.
private val SAID = Regex(
    """^\s*(\[FAILED]|[✖×]\s.*(:|\[FAILED])\s*$|[✖×]\s+(found )?\d+ problems?\b)""" +
        """|^\S.*\.{3,}.*Failed$|^Found \d+ errors?\b"""
)

// "  12:7  error  …": eslint's and stylelint's rows, under their file's line.
private val UNDER_FILE = Regex("""^\s+\d+:\d+\s""")
private val INDENTED = Regex("""^\s+\S""")
private val PATH_LIKE = Regex("""[\\/]|\.\w+$""")

/**
 * The lines the hook panel's folded [output] shows (iOS `CommitHookPreview`, the desktop's
 * `hookPreview.ts`): the ones that report something, each under its file's line, else the
 * last few. [root] is the project's folder on the Mac, when it says; [files] the commit's,
 * by their paths inside it.
 */
internal fun hookPreview(output: String, root: String, files: List<String>): List<CommitHookLine> {
    val lines = output.split("\n")
    val shown = lines.map { it.isNotBlank() && !NOISE.containsMatchIn(it) }
    val fileOf = fileLines(lines)
    val named = fileOf.toSet()
    val findings = lines.indices.filter {
        shown[it] && it !in named && FINDING.containsMatchIn(lines[it]) &&
            !SAID.containsMatchIn(lines[it])
    }
    if (findings.isEmpty()) {
        return lines.filterIndexed { i, _ -> shown[i] }.takeLast(SHOWN_FINDINGS)
            .map { CommitHookLine(it) }
    }
    var current: Int? = null
    return findings.take(SHOWN_FINDINGS).flatMap { at ->
        val row = CommitHookLine(lines[at])
        val above = fileOf[at]
        if (above == null || above == current) return@flatMap listOf(row)
        current = above
        val path = insideProject(lines[above].trim(), root, files)
        listOf(CommitHookLine(path, file = true), row)
    }
}

/** For each line, the one above it naming the file it's about. */
private fun fileLines(lines: List<String>): List<Int?> {
    var current: Int? = null
    return lines.mapIndexed { at, line ->
        if (INDENTED.containsMatchIn(line)) {
            return@mapIndexed current.takeIf { UNDER_FILE.containsMatchIn(line) }
        }
        val names = PATH_LIKE.containsMatchIn(line) && !NOISE.containsMatchIn(line) &&
            !SAID.containsMatchIn(line)
        current = at.takeIf { names }
        null
    }
}

/**
 * [path] inside the project. Where the hook ran in a folder the Mac names another way, the
 * commit's own files say which one it is.
 */
private fun insideProject(path: String, root: String, files: List<String>): String {
    val slashed = path.replace('\\', '/')
    val prefix = root.replace('\\', '/').removeSuffix("/") + "/"
    // A Windows computer's folders read the same in any case.
    val windows = root.getOrNull(1) == ':'
    if (root.isNotEmpty() && slashed.startsWith(prefix, ignoreCase = windows)) {
        return slashed.drop(prefix.length)
    }
    return files.firstOrNull { slashed.endsWith("/$it") } ?: path
}
