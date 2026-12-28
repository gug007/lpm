package cx.lpm.mobile.core.model

/** A path to a picture on the Mac as attaching one writes it: bare, or in quotes. */
private val ATTACHED_PICTURE = run {
    val root = """(?:/|\\\\|[a-z]:[/\\])"""
    val end = """\.(?:png|jpe?g|gif|webp|bmp|tiff?|heic|heif|svg)"""
    Regex(
        """(?<!\S)(?:'$root[^'\n]*?$end'|"$root(?:\\.|[^"\\\n])*?$end"|$root\S*?$end)(?!\S)""",
        RegexOption.IGNORE_CASE
    )
}
private val SPACES = Regex("""\s+""")

/**
 * A prompt's words, the same as sent and as the agent writes them down: it lifts the
 * pictures out of them, spaces them its own way, and puts a space after a command's "!".
 */
fun sentWords(text: String): String {
    val words = text.replace(ATTACHED_PICTURE, " ").replace(SPACES, " ").trim()
    return if (words.startsWith("! ")) "!" + words.drop(2) else words
}
