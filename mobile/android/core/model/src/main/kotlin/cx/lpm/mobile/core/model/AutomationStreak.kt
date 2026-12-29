package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject

/** How many of the last runs failed one after another, as the Mac counts them. */
data class AutomationStreak(val count: Int, val worked: Worked) {
    sealed interface Worked {
        /** The Mac's runs don't go back that far. */
        data object Unknown : Worked

        data object Never : Worked

        data class At(val at: Long) : Worked
    }

    companion object {
        fun parse(o: JsonObject?): AutomationStreak? {
            val count = o?.int("count") ?: return null
            if (count <= 1) return null
            val at = o.long("workedAt")
            return AutomationStreak(
                count = count,
                worked = when {
                    at != null -> Worked.At(at)
                    o["workedAt"] is JsonNull -> Worked.Never
                    else -> Worked.Unknown
                }
            )
        }
    }
}
