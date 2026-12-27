package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A service that was saved while it ran and still runs with its old settings (iOS
 * `StaleService`).
 */
data class StaleService(
    /** The name it runs under. */
    val name: String,
    /** Its new name, once renamed; empty otherwise. */
    val renamed: String = ""
) {
    /** Its process is still known by the old name, which only a new start ends. */
    val canRestart: Boolean get() = renamed.isEmpty()
}

private val PROCESS_FIELDS = listOf("cmd", "cwd", "port", "env")

/**
 * Null when [service] doesn't run, or runs the same either way. [before] and [after] are
 * its fields as the Mac writes them.
 */
fun Project.staleAfterSaving(
    service: String,
    savedAs: String,
    before: JsonObject,
    after: JsonObject
): StaleService? {
    if (service !in liveServiceNames) return null
    // On a computer with a command of its own, a changed `cmd` changes nothing.
    val ownCmd = allServices.firstOrNull { it.name == service }?.runsSystemCmd == true
    val fields = if (ownCmd) PROCESS_FIELDS - "cmd" else PROCESS_FIELDS
    if (fields.all { before[it] == after[it] }) return null
    return StaleService(service, if (savedAs == service) "" else savedAs)
}
