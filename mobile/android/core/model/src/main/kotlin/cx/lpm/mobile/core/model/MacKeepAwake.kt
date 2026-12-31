package cx.lpm.mobile.core.model

import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlin.math.ceil
import kotlin.math.max
import kotlinx.serialization.json.JsonObject

/**
 * Keep awake on the Mac (`keepAwake` in PROTOCOL.md): kept awake while agents work
 * and for a while after, for a set time, or until turned off. The same words as the
 * Mac's own menu (iOS `MacKeepAwake`).
 */
data class MacKeepAwake(
    val supported: Boolean,
    val mode: Mode,
    val active: Boolean,
    /** The agents that hold it: those at work, and those waiting while they count. */
    val agents: Int,
    /** Milliseconds until the set time or the after-agents countdown ends, as of arrival. */
    val endsIn: Long?,
    val tailMinutes: Int,
    val floor: Int,
    val power: Power,
    /** Agents waiting for an answer, whether they hold it or not. */
    val waiting: Int = 0,
    /** Null from an older Mac, which always counts them. */
    val countWaiting: Boolean? = null,
    /** The set time goes back to following agents when it ends. */
    val agentsAfter: Boolean = false,
    /** Somebody is in a tab it shares, which holds it whatever the mode. */
    val sharing: Boolean = false,
    /** What the switch under Mobile devices holds it for: "phones" or "computers". */
    val reach: String? = null,
    /** It goes to sleep once its agents finish, this one time. */
    val sleepAfter: Boolean = false
) {
    enum class Mode(val rawValue: String) {
        Off("off"),
        Agents("agents"),
        Timed("timed"),
        Always("always");

        companion object {
            fun of(rawValue: String?): Mode? = entries.firstOrNull { it.rawValue == rawValue }
        }
    }

    enum class Power(val rawValue: String) {
        Unsupported("unsupported"),
        Idle("idle"),
        Failed("failed"),
        Awake("awake"),
        Battery("battery"),
        Low("low");

        companion object {
            fun of(rawValue: String?): Power =
                entries.firstOrNull { it.rawValue == rawValue } ?: Idle
        }
    }

    /** On, but the Mac isn't held: on battery, at the battery limit, or the system refused. */
    val paused: Boolean
        get() = mode != Mode.Off &&
            (power == Power.Battery || power == Power.Low || power == Power.Failed)

    /** Holding now. */
    val isOn: Boolean get() = mode != Mode.Off && active && !paused

    /** The short text beside the Mac's name: "2 agents", "4:32", "On", "Paused". */
    fun badge(leftSeconds: Double?): String? = when {
        paused -> "Paused"

        mode == Mode.Off -> null

        mode == Mode.Agents -> when {
            agents > 0 -> if (agents == 1) "1 agent" else "$agents agents"
            else -> leftSeconds?.let(::shortLeft) ?: "Agents"
        }

        mode == Mode.Timed -> shortLeft(leftSeconds ?: 0.0)

        else -> "On"
    }

    /** What holds and until when. */
    fun line(leftSeconds: Double?, now: Instant, zone: ZoneId): String = when (mode) {
        Mode.Off ->
            heldFor?.let { "Only $it keeps it awake." } ?: "Sleeps on its usual schedule."

        Mode.Agents -> when {
            agents > 0 -> "$holdingText. $afterLast"

            leftSeconds != null -> {
                val ends = "${if (sleepAfter) "Goes to sleep" else "Can sleep"} in " +
                    clock(leftSeconds)
                if (waiting > 0) {
                    "${waits(waiting)}. $ends unless you answer."
                } else {
                    "Agents finished. $ends unless another one starts."
                }
            }

            waiting > 0 -> {
                val which = if (waiting == 1) "it" else "one"
                "${waits(waiting)}. Stays awake once $which works again."
            }

            else -> "No agent is working. Stays awake when the next one starts."
        }

        Mode.Timed -> {
            val left = leftSeconds ?: 0.0
            val until = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withZone(zone)
                .format(now.plusMillis((left * 1000).toLong()))
            val after = if (agentsAfter) ", then while agents work" else ""
            "Awake until $until · ${span(ceil(left / 60).toInt())} left$after."
        }

        Mode.Always -> "Awake until you turn it off."
    }

    /** The agents that hold it because they wait for an answer. */
    private val holdingWaiting: Int
        get() = if (countWaiting == true) minOf(waiting, agents) else 0

    /** "2 agents working", "1 agent waits for you", "2 agents working, 1 waiting for you". */
    private val holdingText: String
        get() {
            val waits = holdingWaiting
            val working = agents - waits
            return when {
                working == 0 -> waits(waits)
                waits > 0 -> "${count(working)} working, $waits waiting for you"
                else -> "${count(working)} working"
            }
        }

    private val afterLast: String
        get() = if (tailMinutes > 0) {
            "Stays awake ${span(tailMinutes)} after the last one finishes" +
                if (sleepAfter) ", then goes to sleep." else "."
        } else {
            "${if (sleepAfter) "Goes to" else "Can"} sleep as soon as the last one finishes."
        }

    /**
     * What holds it though no mode does: a shared tab, or the switch under Mobile devices
     * in its Settings.
     */
    val heldFor: String?
        get() = when {
            active -> null
            sharing && power == Power.Awake -> "a shared tab"
            reach == "phones" -> "remote control"
            reach == "computers" -> "Allow control"
            else -> null
        }

    /** The end of the sentence about a set time picked now. */
    val afterSetTime: String
        get() {
            val follows = mode == Mode.Agents || (mode == Mode.Timed && agentsAfter)
            return if (countWaiting != null && follows) AFTER_AGENTS else AFTER_USUAL
        }

    /**
     * Why a mode that is on isn't holding, and what that leaves at risk; null while it
     * holds.
     */
    fun pausedNote(macName: String): String? {
        if (!paused) return null
        if (power == Power.Failed) {
            return "Couldn't keep $macName awake. Turn it off and on to try again."
        }
        val why = if (power == Power.Low) "Battery at $floor% or less" else "On battery"
        val working = when (val atWork = agents - holdingWaiting) {
            0 -> ""
            1 -> " while 1 agent is working"
            else -> " while $atWork agents are working"
        }
        return "$why, so $macName can sleep$working."
    }

    /** The way out while it's paused on battery: a setting only the Mac changes. */
    fun batteryHint(noun: String): String? =
        "Turn on “On battery too” on the $noun to keep it awake."
            .takeIf { paused && power == Power.Battery }

    companion object {
        val PRESETS = listOf(30, 60, 120, 240, 480)

        private const val AFTER_AGENTS = "then while agents work"
        const val AFTER_USUAL = "then sleeps on its usual schedule"

        private fun count(n: Int): String = if (n == 1) "1 agent" else "$n agents"

        private fun waits(n: Int): String = "${count(n)} ${if (n == 1) "waits" else "wait"} for you"

        /** What the menu adds to a set time that is running. */
        val EXTENSIONS = listOf(30, 60, 120)

        /** The longest set time the Mac takes: 99 hours 59 minutes. */
        const val MAX_MINUTES = 5999

        fun parse(o: JsonObject): MacKeepAwake? {
            val mode = Mode.of(o.string("mode")) ?: return null
            return MacKeepAwake(
                supported = o.bool("supported") ?: true,
                mode = mode,
                active = o.bool("active") ?: false,
                agents = o.int("agents") ?: 0,
                endsIn = o.long("endsIn"),
                tailMinutes = o.int("tailMinutes") ?: 5,
                floor = o.int("floor") ?: 20,
                power = Power.of(o.string("power")),
                waiting = o.int("waiting") ?: 0,
                countWaiting = o.bool("countWaiting"),
                agentsAfter = o.bool("agentsAfter") ?: false,
                sharing = o.bool("sharing") ?: false,
                reach = o.string("reach"),
                sleepAfter = o.bool("sleepAfter") ?: false
            )
        }

        /** "4:32" or "1:29:58", rounded up so it reads 0:01 until the very end. */
        fun clock(seconds: Double, round: (Double) -> Double = ::ceil): String {
            val total = max(0, round(seconds).toInt())
            val h = total / 3600
            val m = (total % 3600) / 60
            val s = total % 60
            return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%d:%02d".format(m, s)
        }

        /** "1h 42m", "42m", then "4:32" in the last ten minutes, as the Mac's sidebar says it. */
        fun shortLeft(seconds: Double): String {
            if (seconds <= 600) return clock(seconds)
            val minutes = ceil(seconds / 60).toInt()
            val h = minutes / 60
            val m = minutes % 60
            if (h == 0) return "${m}m"
            return if (m == 0) "${h}h" else "${h}h ${m}m"
        }

        /** "45 min", "2 h", "1 h 30 min". */
        fun span(minutes: Int): String {
            val h = minutes / 60
            val m = minutes % 60
            if (h == 0) return "$m min"
            return if (m == 0) "$h h" else "$h h $m min"
        }

        /** A preset's menu title: "For 30 Minutes", "For 2 Hours". */
        fun presetTitle(minutes: Int): String {
            if (minutes < 60) return "For $minutes Minutes"
            val h = minutes / 60
            return if (h == 1) "For 1 Hour" else "For $h Hours"
        }

        /** An extension's menu title: "Add 30 Minutes", "Add 1 Hour", "Add 2 Hours". */
        fun extendTitle(minutes: Int): String {
            if (minutes < 60) return "Add $minutes Minutes"
            val h = minutes / 60
            return if (h == 1) "Add 1 Hour" else "Add $h Hours"
        }

        /**
         * When the clock in [zone] next shows [hour]:[minute]: today if that's still
         * ahead, otherwise tomorrow. As iOS's `Calendar.nextDate(…, .nextTime)`, a time
         * the clock skips is the first one after the gap, and one it shows twice counts
         * both times.
         */
        fun nextTime(hour: Int, minute: Int, now: Instant, zone: ZoneId): ZonedDateTime {
            val today = now.atZone(zone).toLocalDate()
            return sequenceOf(today, today.plusDays(1))
                .map { day ->
                    val time = day.atTime(hour, minute)
                    val gap = zone.rules.getTransition(time)?.takeIf { it.isGap }
                    (gap?.dateTimeAfter ?: time).atZone(zone)
                }
                .flatMap { sequenceOf(it, it.withLaterOffsetAtOverlap()) }
                .first { it.toInstant() > now }
        }

        /** The minutes a set time needs to last until [end], rounded up, within 1…[MAX_MINUTES]. */
        fun minutesUntil(end: Instant, now: Instant): Int {
            val minutes = ceil((end.toEpochMilli() - now.toEpochMilli()) / 60_000.0).toInt()
            return minutes.coerceIn(1, MAX_MINUTES)
        }
    }
}
