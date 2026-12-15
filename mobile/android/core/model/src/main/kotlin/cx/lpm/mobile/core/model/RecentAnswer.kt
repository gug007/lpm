package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * One answer a terminal's agent gave, as the raw markdown it wrote (iOS `RecentAnswer`).
 * [at] is unix millis, null when the transcript record carried no timestamp.
 */
data class RecentAnswer(val text: String, val at: Long? = null) {
    companion object {
        fun parse(o: JsonObject) = RecentAnswer(
            text = o.string("text").orEmpty(),
            at = o.long("at")
        )
    }
}
