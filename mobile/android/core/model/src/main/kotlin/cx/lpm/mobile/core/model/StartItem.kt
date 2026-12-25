package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * One thing a project is missing before its services can run, as the Mac found it
 * (startcheck/): packages nobody installed, an env file nobody copied, a tool that
 * isn't there, a database that isn't up. The words come from the Mac.
 */
data class StartItem(
    val id: String,
    val title: String,
    val detail: String = "",
    /** What the button that sorts it out says; null when lpm can't. */
    val action: String? = null,
    /** What that button runs in a tab on the Mac. */
    val command: String? = null,
    /** It was run, and hasn't done its work yet. */
    val started: Boolean = false
) {
    companion object {
        fun parse(o: JsonObject): StartItem? {
            return StartItem(
                id = o.string("id") ?: return null,
                title = o.string("title") ?: return null,
                detail = o.string("detail").orEmpty(),
                action = o.string("action"),
                command = o.string("command"),
                started = o.bool("started") ?: false
            )
        }
    }
}

/** A start waiting on what's missing. No items left means it's ready to start. */
data class HeldStart(
    val project: String,
    val label: String,
    val profile: String = "",
    val items: List<StartItem> = emptyList(),
    /** The one service that starts, with what it depends on; empty for the project. */
    val service: String = ""
) {
    val ready: Boolean get() = items.isEmpty()
    val name: String get() = service.ifEmpty { label }
}
