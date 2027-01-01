package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * What gets a new copy ready on the Mac: the install or the setup script that runs in it,
 * which its services wait for. [startedAt] in unix millis.
 */
data class CopySetup(val command: String, val startedAt: Long) {
    companion object {
        fun parse(o: JsonObject): CopySetup? = o.string("command")?.let {
            CopySetup(command = it, startedAt = o.long("startedAt") ?: 0)
        }
    }
}

/**
 * Its services wait: half a copy's packages may be missing, or its whole folder. Ones
 * it already runs can be stopped.
 */
val Project.startWaits: Boolean get() = (setup != null || folderGone != null) && !running
