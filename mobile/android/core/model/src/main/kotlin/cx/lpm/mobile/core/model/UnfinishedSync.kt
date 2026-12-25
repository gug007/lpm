package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A synced copy whose first sync isn't through, so files are missing (PROTOCOL.md,
 * `unfinishedSync`). [from] is the computer it is copied from, [why] the reason a stopped
 * one stopped, as a sentence.
 */
data class UnfinishedSync(val from: String, val state: State, val why: String = "") {
    enum class State(val rawValue: String) {
        Arriving("arriving"),
        Waiting("waiting"),
        Stopped("stopped")
    }

    /** It won't go on by itself just now. */
    val isHeldUp: Boolean get() = state != State.Arriving

    companion object {
        fun parse(o: JsonObject): UnfinishedSync? {
            val from = o.string("from")?.ifEmpty { null } ?: return null
            return UnfinishedSync(
                from = from,
                state = State.entries.firstOrNull { it.rawValue == o.string("state") }
                    ?: State.Arriving,
                why = o.string("why").orEmpty()
            )
        }
    }
}
