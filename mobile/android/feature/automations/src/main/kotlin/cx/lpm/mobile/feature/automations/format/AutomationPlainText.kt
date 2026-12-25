package cx.lpm.mobile.feature.automations.format

/**
 * Markdown as the plain text it says, for a line that shows no formatting. Only real
 * marks go: a "#" that opens a line, and "*", "_" or backticks that wrap something. The
 * same signs in "#431", "customer_id" or "2 * 3" are the words. The rules are the
 * desktop's (`markdownPlain.ts`); [read] bounds how much of a long text is worked through.
 */
fun automationPlainText(markdown: String, read: Int = Int.MAX_VALUE): String {
    val code = mutableListOf<String>()
    return markdown
        .replace(HELD, "")
        .replace(fence, " ")
        .take(read)
        .replace(codeSpan) {
            code += it.groupValues[2]
            "$HELD${code.lastIndex}$HELD"
        }
        .replace(rule, "")
        .replace(quote, "")
        .replace(heading, "")
        .replace(starBullet, "")
        .replace(tableRow) {
            val cells = it.groupValues[1]
            if (tableDivider.matches(cells)) "" else cells.replace('|', ' ')
        }
        .replace(link) { it.groupValues[1] }
        .replace(stars, ::withoutStars)
        .replace(underscores, ::withoutUnderscores)
        .replace(heldCode) { held ->
            held.groupValues[1].toIntOrNull()?.let(code::getOrNull).orEmpty()
        }
        .replace(space, " ")
        .trim()
}

/** "*.ts or *.tsx": one star before a dot is a pattern, not emphasis. */
private fun withoutStars(match: MatchResult): String {
    val (before, marks, text) = match.destructured
    return if (marks == "*" && text.startsWith(".")) match.value else before + text
}

/**
 * "__init__" and "__tests__" are names; bold has more than one word in it, or is written
 * with stars.
 */
private fun withoutUnderscores(match: MatchResult): String {
    val (before, marks, text) = match.destructured
    return if (marks == "__" && word.matches(text)) match.value else before + text
}

/** Stands for a piece of code while the marks around it are read. */
private const val HELD = "\u0000"
private val heldCode = Regex("\\x00(\\d+)\\x00")

private val fence = Regex("""```[\s\S]*?(```|$)""")
private val codeSpan = Regex("""(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)""")
private val rule = Regex("""^[ \t]*([*_])([ \t]*\1){2,}[ \t]*$""", RegexOption.MULTILINE)
private val heading = Regex("""^[ \t]*#{1,6}([ \t]+|$)""", RegexOption.MULTILINE)
private val quote = Regex("""^[ \t]*(>[ \t]?)+""", RegexOption.MULTILINE)
private val starBullet = Regex("""^[ \t]*\*[ \t]+""", RegexOption.MULTILINE)
private val tableRow = Regex("""^[ \t]*\|(.*)\|[ \t]*$""", RegexOption.MULTILINE)
private val tableDivider = Regex("""[\s|:\-]*""")
private val link = Regex("""\[([^\]\n]*)\]\([^)\n]*\)""")

// `\w` is spelled out: on the phone it takes in other scripts, and only ASCII on the desktop.
private val stars = Regex(
    """(^|[^A-Za-z0-9_*/\\.])(\*{1,3})(?=[^\s*/])(.*?[^\s*])\2(?![A-Za-z0-9_*])""",
    RegexOption.MULTILINE
)
private val underscores = Regex(
    """(^|[^\p{L}\p{N}_/\\.$@#\-])(_{1,3})(?=[^\s_/])(.*?[^\s_])\2(?!\S?[\p{L}\p{N}_])""",
    RegexOption.MULTILINE
)
private val word = Regex("""[\p{L}\p{N}_]+""")
private val space = Regex("""[\s\p{Z}\u0085]+""")
