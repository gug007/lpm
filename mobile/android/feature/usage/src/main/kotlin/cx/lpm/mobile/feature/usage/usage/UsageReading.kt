package cx.lpm.mobile.feature.usage.usage

import cx.lpm.mobile.core.model.LimitWindow
import cx.lpm.mobile.core.model.blockedUntil
import cx.lpm.mobile.core.model.resetShort
import cx.lpm.mobile.core.model.takeIfLive
import kotlin.math.roundToLong

data class PickedWindow(
    val win: LimitWindow?,
    val label: String,
    val short: String,
    val windowMs: Double
) {
    internal fun timeLeft(now: Double): Double? = win?.takeIf { it.usedPercent > WARN_FROM_PERCENT }
        ?.let { runsOutIn(computePace(it, windowMs, now)) }
}

/**
 * Below this a fast start is just a start: it says little about where the window ends up.
 * The desktop's `WARN_FROM_PERCENT`.
 */
private const val WARN_FROM_PERCENT = 60.0

/**
 * A tool's or account's use as of [now], as a usage row reads it (iOS `UsageReading`):
 * the weekly window — the one that actually runs out on people, and the desktop
 * sidebar's default — falling back to the 5-hour one, with the other one for the row's
 * lower lane. A 5-hour limit that is used up takes the row until it resets, unless the
 * weekly one is too and keeps the account waiting longer. Where it [warns], a window about
 * to run out before its reset takes it too, the sooner of two. A window past its reset
 * describes one that no longer exists and is left out. A plan without a 5-hour window has
 * the weekly one alone.
 */
class UsageReading(
    weekly: LimitWindow?,
    fiveHour: LimitWindow?,
    private val now: Double,
    noFiveHour: Boolean = false,
    warns: Boolean = false
) {
    val main: PickedWindow
    val other: PickedWindow?

    /** How long [main] has left when it runs out before its reset; only where it warns. */
    val outIn: Double?

    init {
        val week = PickedWindow(weekly?.takeIfLive(now), "weekly", "", WEEKLY_MS)
        val five = PickedWindow(fiveHour?.takeIfLive(now), "5-hour", "5h", FIVE_HOUR_MS)
        val fiveWait = blockedUntil(five.win)
        val weekWait = blockedUntil(week.win)
        val warning = warns && fiveWait == 0.0 && weekWait == 0.0
        val fiveLeft = if (warning) five.timeLeft(now) else null
        val weekLeft = if (warning) week.timeLeft(now) else null
        val fiveFirst = fiveLeft != null && fiveLeft < (weekLeft ?: Double.POSITIVE_INFINITY)
        if (noFiveHour) {
            main = week
            other = null
        } else if (week.win == null || fiveWait > weekWait || fiveFirst) {
            main = five
            other = week
        } else {
            main = week
            other = five
        }
        outIn = if (main === five) fiveLeft else weekLeft
    }

    val hasWindow: Boolean get() = main.win != null

    /** The window is used up: nothing goes through until it resets, however old the reading. */
    val reached: Boolean get() = blockedUntil(main.win) > 0

    /** The window's use as the tool reported it, 0 when it sent no figure; null without one. */
    val used: Double? get() = main.win?.let(::usedOf)

    val otherUsed: Double? get() = other?.win?.let(::usedOf)

    /** How much of the bar is filled (0…1); null without a window. */
    val fraction: Double? get() = used?.let { it.coerceIn(0.0, 100.0) / 100 }

    /** How far through its window the clock is (0…1), where the pace tick sits. */
    val pace: Double?
        get() = computePace(main.win, main.windowMs, now)?.let { it.elapsedPercent / 100 }

    /** When the window comes back, as a bare duration; empty without one. */
    val reset: String get() = main.win?.let { resetShort(it.resetsAt, now) }.orEmpty()

    val percentText: String get() = used?.let { "${it.roundToLong()}%" }.orEmpty()
}

private fun usedOf(win: LimitWindow): Double =
    if (win.usedPercent.isFinite()) win.usedPercent else 0.0
