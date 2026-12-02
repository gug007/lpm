package cx.lpm.mobile.core.model

/**
 * The files a conversation's steps touched, by every name an answer may give them:
 * "page.tsx", "app/checkout/page.tsx" or the whole path. A name two files share
 * opens neither.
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

    /** The file a name in an answer stands for, when it's one of the files. */
    fun path(name: String): String? {
        var key = name.trim { it == ' ' || it == '\t' }
        if (key.startsWith("./")) key = key.drop(2)
        // A line, and a column, after the name.
        key = key.replace(LINE_SUFFIX, "")
        return paths[key]
    }

    override fun equals(other: Any?): Boolean =
        other is ConversationFileLinks && other.paths == paths

    override fun hashCode(): Int = paths.hashCode()

    private companion object {
        val LINE_SUFFIX = Regex(""":\d+(:\d+)?$""")
    }
}
