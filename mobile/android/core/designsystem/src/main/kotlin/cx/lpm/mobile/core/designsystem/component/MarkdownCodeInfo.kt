package cx.lpm.mobile.core.designsystem.component

/** The file a code block shows lines of, as its fence names it, and where in it. */
data class CodeFile(val raw: String, val line: Int = 0, val col: Int = 0) {
    /** "src/auth.ts:40", or the name alone with no line. */
    val label: String get() = if (line > 0) "$raw:$line" else raw
}

/**
 * A fence's language and the file it names, as agents write one: on the language
 * (`ts:src/auth.ts:40`), in its place (`src/auth.ts`), or after it
 * (`ts title="src/auth.ts"`, `ts src/auth.ts`). iOS `MarkdownCodeInfo`, the desktop's
 * codeBlockInfo.ts.
 */
data class MarkdownCodeInfo(val language: String, val file: CodeFile?) {
    companion object {
        /** The longest a line can be and still fit a code block on a phone. */
        private const val WRAP_FROM = 40

        /**
         * Code with a line that may run past the block's edge offers Wrap, here and on
         * the desktop alike (its codeWrap.ts). Counted as the desktop counts, in UTF-16.
         */
        fun offersWrap(code: String): Boolean = code.split('\n').any { it.length > WRAP_FROM }

        private val diffSign = Regex("^(@@.*|[-+ ])", RegexOption.MULTILINE)

        /** The same for a diff, by what its lines say without their signs. */
        fun diffOffersWrap(diff: String): Boolean = offersWrap(diff.replace(diffSign, ""))

        fun of(opening: String): MarkdownCodeInfo {
            val info = opening.dropWhile { it == '`' || it == '~' }.trim()
            val named = info.substringBefore(' ')
            val meta = info.drop(named.length).trim()
            val cut = named.indexOf(':')
            if (cut > 0) {
                file(named.substring(cut + 1))?.let {
                    return MarkdownCodeInfo(named.substring(0, cut), it)
                }
            }
            if (named.any { it == '.' || it == '/' }) {
                file(named)?.let { return MarkdownCodeInfo(extension(it.raw), it) }
            }
            if (meta.isEmpty()) return MarkdownCodeInfo(named, null)
            val said = TITLED.find(meta)?.groupValues?.get(1) ?: meta.substringBefore(' ')
            return MarkdownCodeInfo(named, file(said))
        }

        private fun file(text: String): CodeFile? {
            val match = PLACED.matchEntire(text.trim()) ?: return null
            val raw = match.groupValues[1]
            if (!SHAPE.matches(raw)) return null
            val line = (match.groups[2] ?: match.groups[4])?.value?.toIntOrNull() ?: 0
            return CodeFile(raw, line, match.groups[3]?.value?.toIntOrNull() ?: 0)
        }

        private fun extension(path: String): String =
            path.substringAfterLast('/').substringAfterLast('.', "")

        /** A name, then a line and column (`:40:2`) or a GitHub anchor (`#L40`). */
        private val PLACED = Regex("""(.*?)(?::(\d+)(?::(\d+))?|#L(\d+))?""")
        private val SHAPE = Regex("""[^\s:]*[\w-]\.[A-Za-z]\w{0,9}""")
        private val TITLED = Regex("""(?:title|file|filename)=["']?([^"'\s]+)""")
    }
}
