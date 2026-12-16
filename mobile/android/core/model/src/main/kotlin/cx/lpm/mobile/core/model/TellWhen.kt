package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** What runs in a plain terminal, as the Mac's `terminalRun` frame gives it (iOS `TerminalRun`). */
data class TerminalRun(
    /** Tells this command from the next one typed in the same terminal. */
    val run: String,
    /** "npm test", or empty when the shell doesn't say. */
    val name: String,
    /** When it started, in Unix milliseconds, if the Mac saw it start. */
    val startedAt: Long? = null
) {
    companion object {
        fun parse(o: JsonObject): TerminalRun? {
            val run = o.string("run")?.takeIf { it.isNotEmpty() } ?: return null
            return TerminalRun(
                run = run,
                name = o.string("name").orEmpty(),
                startedAt = o.numberLong("startedAt")
            )
        }
    }
}

/**
 * What the Mac tells of, by its id: the terminal a command runs in, or the background run's
 * own, which are never alike (iOS `tellWhenId`).
 */
fun tellWhenId(o: JsonObject): String? = listOf("terminal", "runId").firstNotNullOfOrNull { key ->
    o.string(key)?.takeIf { it.isNotEmpty() }
}

/** It's over, and how it went, in the Mac's own words (iOS `TellWhenNews`). */
data class TellWhenNews(
    val id: String,
    val project: String,
    val title: String,
    val body: String,
    /** The terminal to open, while its tab is still there. */
    val terminalId: String? = null
) {
    companion object {
        fun parse(o: JsonObject) = TellWhenNews(
            id = tellWhenId(o).orEmpty(),
            project = o.string("project").orEmpty(),
            title = o.string("title").orEmpty(),
            body = o.string("body").orEmpty(),
            terminalId = o.string("terminal").takeIf { o.bool("tab") == true }
        )
    }
}
