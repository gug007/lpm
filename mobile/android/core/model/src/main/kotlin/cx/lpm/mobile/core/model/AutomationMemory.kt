package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** The session an automation's runs read and save, in each project they run in. */
data class AutomationMemory(
    val session: String,
    /** When a run last saved it, by project, unix seconds. */
    val saved: Map<String, Long>
) {
    companion object {
        fun parse(o: JsonObject?): AutomationMemory? {
            val session = o?.string("session")?.takeIf { it.isNotEmpty() } ?: return null
            val saved = o.objects("saved").orEmpty().mapNotNull { row ->
                row.long("at")?.let { row.string("project").orEmpty() to it }
            }
            return AutomationMemory(session, saved.toMap())
        }
    }
}
