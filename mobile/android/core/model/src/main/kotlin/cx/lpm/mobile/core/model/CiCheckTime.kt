package cx.lpm.mobile.core.model

import java.time.OffsetDateTime
import kotlin.math.roundToInt
import kotlinx.serialization.json.JsonObject

/**
 * How a check stands in time, as the desktop's checks menu says it: "1m 20s, usually 2m"
 * while it runs, "Passed in 22s" after. Times are Unix millis.
 */
data class CiCheckTime(
    val startedAt: Long? = null,
    val completedAt: Long? = null,
    /** How many seconds it usually takes; null until the Mac knows. */
    val usual: Int? = null
) {
    fun text(state: CiCheck.State, now: Long): String = when (state) {
        CiCheck.State.SKIPPED -> "Skipped"

        CiCheck.State.PENDING -> if (startedAt == null) {
            "Waiting"
        } else {
            val elapsed = formatDuration(seconds(startedAt, now))
            usual?.let { "$elapsed, usually ${rough(it)}" } ?: elapsed
        }

        CiCheck.State.PASS, CiCheck.State.FAIL -> if (startedAt == null || completedAt == null) {
            ""
        } else {
            val took = formatDuration(seconds(startedAt, completedAt))
            if (state == CiCheck.State.PASS) "Passed in $took" else "Failed after $took"
        }
    }

    /** How far along a running check is against its usual time; null with none to go by. */
    fun progress(state: CiCheck.State, now: Long): Float? {
        if (state != CiCheck.State.PENDING || startedAt == null) return null
        val usual = usual?.takeIf { it > 0 } ?: return null
        return minOf(FULLEST, seconds(startedAt, now).toFloat() / usual)
    }

    companion object {
        /** A check past its usual time is still running, so its bar never quite fills. */
        private const val FULLEST = 0.95f

        fun parse(o: JsonObject) = CiCheckTime(
            startedAt = millis(o.string("startedAt")),
            completedAt = millis(o.string("completedAt")),
            usual = o.int("usualSeconds")
        )

        /** "25s", "2m": near enough for how long something usually takes. */
        fun rough(seconds: Int): String {
            if (seconds < 60) return "${((seconds / 5f).roundToInt() * 5).coerceIn(5, 55)}s"
            return formatDuration((seconds / 60f).roundToInt() * 60L)
        }

        private fun seconds(from: Long, to: Long): Long = maxOf(0L, (to - from) / 1000)

        private fun millis(text: String?): Long? = text?.let {
            runCatching { OffsetDateTime.parse(it).toInstant().toEpochMilli() }.getOrNull()
        }
    }
}
