package cx.lpm.mobile.core.model

/**
 * The files a conversation's steps touched, by every name an answer may give them:
 * "page.tsx", "app/checkout/page.tsx" or the whole path. A name two files share
 * opens neither. Any other path in a folder opens too, as it would from the terminal.
 */
class ConversationFileLinks(items: List<ConversationItem>) {
    private val paths: Map<String, String>

    init {
        val paths = mutableMapOf<String, String>()
        val shared = mutableSetOf<String>()
        val files = items.mapNotNull { it.tool?.path }.filter { it.isNotEmpty() }.toSet()
        for (path in files) {
            val parts = path.split('/').filter { it.isNotEmpty() }
            val names = parts.indices.map { parts.drop(it).joinToString("/") } + path
            for (name in names) {
                val other = paths[name]
                if (other != null && other != path) shared += name else paths[name] = path
            }
        }
        shared.forEach { paths.remove(it) }
        this.paths = paths
    }

    /**
     * The file a name in an answer stands for, when it's one of the files or a path.
     * A Markdown link's target is read the same way.
     */
    fun path(name: String): String? {
        val written = name.trim(' ', '\t').removePrefix("file://").replace(POSITION, "")
        return paths[written.removePrefix("./")] ?: written.takeIf(PATH_SHAPE::matches)
    }

    override fun equals(other: Any?): Boolean =
        other is ConversationFileLinks && other.paths == paths

    override fun hashCode(): Int = paths.hashCode()

    companion object {
        /** A line, and a column, after a name: `:12:3` or `#L12C3`. */
        private val POSITION = Regex(""":\d+(:\d+)?$|#L\d+(C\d+)?(-L?\d+)?$""")

        /**
         * A file in a folder by the terminal's rules (pathtap.js): `/abs/a.ts`, `~/a.md`,
         * `./a.ts` or `src/a.ts`, ending in an extension.
         */
        private val PATH_SHAPE =
            Regex("""(~/|\.{1,2}/|/|[\w.\-][\w.@+\-]*/)[\w.@+\-/]*\.[A-Za-z]\w{0,9}""")

        /** Where paths are written in [text]. */
        fun written(text: String): List<IntRange> =
            PATH_SHAPE.findAll(text).map { it.range }.toList()

        private val ADDRESS = Regex("""https?://\S+""")

        /** Where paths are written in a block of code, outside its web addresses. */
        fun writtenInCode(text: String): List<IntRange> {
            val addresses = ADDRESS.findAll(text).map { it.range }.toList()
            return written(text).filter { path ->
                addresses.none { it.first <= path.last && path.first <= it.last }
            }
        }
    }
}
