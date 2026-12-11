package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** A crashed service the Mac is about to start again: which try it is, out of how many. */
data class ServiceRestarting(val attempt: Int, val of: Int) {
    companion object {
        fun parse(o: JsonObject): ServiceRestarting =
            ServiceRestarting(attempt = o.int("try") ?: 1, of = o.int("of") ?: 1)
    }
}
