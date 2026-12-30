package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A pause over every automation, as the Mac says it; without [until] (unix seconds) it
 * lasts until somebody resumes them.
 */
data class AutomationsPause(val until: Long? = null) {
    fun holds(nowSecs: Long): Boolean = until == null || nowSecs < until

    companion object {
        fun parse(o: JsonObject?): AutomationsPause? =
            o?.let { AutomationsPause(until = it.long("until")) }
    }
}

/** The pause it is under, once it hasn't run out. */
fun AutomationJob.pauseNow(nowSecs: Long): AutomationsPause? =
    paused?.takeIf { valid && it.holds(nowSecs) }

/** It starts by itself, so a pause over every automation holds it. */
val AutomationJob.startsByItself: Boolean get() = valid && enabled && hasOnOffSwitch
