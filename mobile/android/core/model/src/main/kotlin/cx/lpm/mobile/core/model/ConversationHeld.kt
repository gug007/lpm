package cx.lpm.mobile.core.model

import kotlin.math.roundToLong
import kotlinx.serialization.json.JsonObject

/**
 * What holds Claude Code up, which only its screen says: a request it keeps trying
 * again, a plan's limit it waits out to go on by itself, or its conversation it sums up
 * to free up context. Read by the Mac (agent_screen_held.rs) and said with each frame while it lasts.
 */
sealed interface ConversationHeld {
    /** A request failed, and goes out again at [next], in Unix milliseconds. */
    data class Retry(val reason: String, val next: Long, val attempt: Int, val of: Int) :
        ConversationHeld

    /** The turn goes on by itself [at] a time, once the limit resets: "at 4am", "shortly". */
    data class Limit(val at: String) : ConversationHeld

    /** The conversation is being summed up. */
    data object Compact : ConversationHeld

    companion object {
        fun parse(o: JsonObject, now: Long = System.currentTimeMillis()): ConversationHeld? =
            when (o.string("kind")) {
                "retry" -> Retry(
                    reason = o.string("reason").orEmpty(),
                    next = now + (o.int("secs") ?: 0) * 1_000L,
                    attempt = o.int("attempt") ?: 0,
                    of = o.int("of") ?: 0
                )

                "limit" -> o.string("when")?.takeIf { it.isNotEmpty() }?.let(::Limit)

                "compact" -> Compact

                else -> null
            }

        /** "in 9s", or "now" once the time is up. */
        fun countdown(next: Long, now: Long): String {
            val secs = ((next - now) / 1000.0).roundToLong()
            return if (secs > 0) "in ${formatDuration(secs)}" else "now"
        }
    }
}
