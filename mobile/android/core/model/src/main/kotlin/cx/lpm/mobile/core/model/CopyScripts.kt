package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * One of the two scripts a project runs for its copies (iOS `CopyScript`, the
 * desktop's copyScripts.ts): what runs, the one in the repo's .lpm.yml, and whether
 * that one still waits for an OK.
 */
data class CopyScript(val command: String = "", val repo: String = "", val held: Boolean = false) {
    /** What Allow is about. Empty once something else was typed over the repo's. */
    val toAllow: String get() = if (held && command == repo) repo else ""

    companion object {
        fun parse(o: JsonObject?): CopyScript = CopyScript(
            command = o?.string("command").orEmpty(),
            repo = o?.string("repo").orEmpty(),
            held = o?.bool("held") ?: false
        )
    }
}

data class CopyScripts(
    val setup: CopyScript = CopyScript(),
    val cleanup: CopyScript = CopyScript()
) {
    val held: Boolean get() = setup.held || cleanup.held

    companion object {
        fun parse(o: JsonObject?): CopyScripts = CopyScripts(
            setup = CopyScript.parse(o?.obj("setup")),
            cleanup = CopyScript.parse(o?.obj("cleanup"))
        )
    }
}

/** The scripts as the Duplicate sheet's fields hold them; null until they're typed in. */
data class CopyScriptsDraft(val setup: String? = null, val cleanup: String? = null)
