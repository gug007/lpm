package cx.lpm.mobile.core.model

import java.time.Duration
import java.time.Instant
import java.util.Locale
import kotlin.math.ceil

/**
 * What a limit bar says about the Mac being awake when something continues at the reset:
 * it goes out only from there, awake with lpm open (iOS `LimitAwake`).
 */
object LimitAwake {
    enum class Need {
        /** Keep awake can see it through. */
        Hold,

        /** It can't. */
        Say,

        /** Keep awake is on for it, but power stops it. */
        Stopped
    }

    /** Keep awake as it was, and until when the bar's button had it stay on. */
    data class Before(
        val mode: MacKeepAwake.Mode,
        val endsAt: Instant?,
        val until: Instant,
        val agentsAfter: Boolean = false
    )

    /** A time this close needs no word: the Mac is in use. */
    private val Soon = Duration.ofMinutes(30)

    /** How late it may still go out, so how long past its time the Mac stays awake. */
    private val Late = Duration.ofMinutes(5)

    /** Null when nothing needs saying about [at]. */
    fun need(state: MacKeepAwake, endsAt: Instant?, at: Instant, now: Instant): Need? {
        if (Duration.between(now, at) < Soon) return null
        val lasts = state.mode == MacKeepAwake.Mode.Always ||
            (state.mode == MacKeepAwake.Mode.Timed && endsAt != null && endsAt >= at)
        return when {
            lasts -> Need.Stopped.takeIf { state.paused }
            state.supported && minutes(at, now) <= MacKeepAwake.MAX_MINUTES -> Need.Hold
            else -> Need.Say
        }
    }

    fun minutes(until: Instant, now: Instant): Int =
        ceil(Duration.between(now, until.plus(Late)).toMillis() / 60_000.0).toInt()

    fun needWords(macName: String): String = "Needs $macName awake, with lpm open"

    fun heldWords(macName: String): String {
        val name = macName.replaceFirstChar { it.titlecase(Locale.ROOT) }
        return "$name stays awake until then. Keep lpm open. " +
            "Closing a laptop's lid still puts it to sleep."
    }
}
