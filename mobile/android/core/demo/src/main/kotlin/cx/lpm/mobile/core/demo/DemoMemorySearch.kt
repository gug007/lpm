package cx.lpm.mobile.core.demo

private val WHITESPACE = Regex("\\s+")

/**
 * Demo handler for a search over the whole text of a project's memory sessions, which
 * the phone holds only the start of.
 */
internal fun DemoServer.registerMemorySearchHandler() {
    register("memorySearch") { o ->
        val project = o.string("project") ?: return@register
        val query = o.string("query") ?: ""
        val words = query.lowercase().split(WHITESPACE).filter { it.isNotEmpty() }
        pushAfter(0.25) {
            mapOf(
                "t" to "memorySearch",
                "project" to project,
                "query" to query,
                "ok" to true,
                "hits" to memoryHits(project, words)
            )
        }
    }
}

private fun DemoServer.memoryHits(project: String, words: List<String>): List<Dict> =
    sortedMemoryDocs(memoryOwner(project)).mapNotNull { doc ->
        val title = doc.title.lowercase()
        val all = title + "\n" + doc.name + "\n" + doc.content.lowercase()
        if (!words.all { it in all }) return@mapNotNull null
        val missing = words.filter { it !in title }
        var line = ""
        var most = 0
        for (candidate in doc.content.split("\n")) {
            val low = candidate.lowercase()
            val held = missing.count { it in low }
            if (held > most) {
                line = candidate
                most = held
            }
        }
        mapOf("name" to doc.name, "line" to line.trimmingWhitespaces())
    }
