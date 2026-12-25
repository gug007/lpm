package cx.lpm.mobile.core.model

import kotlin.math.roundToLong

/**
 * A window this far gone is near its limit: the desktop's `SWITCH_AT`, past which new
 * sessions take turns elsewhere.
 */
const val USAGE_NEAR_LIMIT = 90.0

/**
 * The line under an account that has reached a limit or is close to one, wherever one is
 * picked: "5-hour limit hit, resets in 1h 45m", in the desktop menus' words. [hit] is a
 * limit that is used up, red; otherwise the account is close to it, amber.
 */
data class AccountLimit(val text: String, val hit: Boolean)

/** The window unless it is past its reset, and so describes one that is gone. */
fun LimitWindow.takeIfLive(now: Double): LimitWindow? =
    takeUnless { resetsAt > 0 && resetsAt * 1000.0 <= now }

/**
 * How long a window keeps its account waiting, as its reset (unix SECONDS): 0 while it
 * has room, without end when nobody said when it resets.
 */
fun blockedUntil(win: LimitWindow?): Double = when {
    win == null || !(win.usedPercent >= 100) -> 0.0
    win.resetsAt > 0 -> win.resetsAt.toDouble()
    else -> Double.POSITIVE_INFINITY
}

/**
 * The limit a reading waits longest for, else the fullest one from [USAGE_NEAR_LIMIT] on;
 * null while both windows have room. [now] is unix millis.
 */
fun accountLimit(data: ProviderLimits?, now: Double): AccountLimit? {
    data ?: return null
    val fiveHour = data.fiveHour.takeUnless { data.noFiveHour }
    val windows = listOf("weekly" to data.weekly, "5-hour" to fiveHour)
        .mapNotNull { (name, win) -> win?.takeIfLive(now)?.let { name to it } }
    windows.maxByOrNull { blockedUntil(it.second) }
        ?.takeIf { blockedUntil(it.second) > 0 }
        ?.let { (name, win) ->
            val hit = "${name.replaceFirstChar(Char::uppercase)} limit hit"
            return AccountLimit(withReset(hit, win, now), hit = true)
        }
    val (name, win) = windows
        .filter { it.second.usedPercent >= USAGE_NEAR_LIMIT }
        .maxByOrNull { it.second.usedPercent } ?: return null
    val used = "${win.usedPercent.roundToLong()}% of $name limit"
    return AccountLimit(withReset(used, win, now), hit = false)
}

/** The limit a menu names under each signed-in account of [tool], by the account's id. */
fun accountLimits(
    snapshot: LimitsSnapshot?,
    tool: String,
    accounts: List<UsageAccount>,
    now: Double
): Map<String, AccountLimit> = accounts.filter { it.signedIn }.mapNotNull { a ->
    accountLimit(snapshot?.entries?.get(limitsKey(tool, a.id)), now)?.let { a.id to it }
}.toMap()

private fun withReset(text: String, win: LimitWindow, now: Double): String =
    listOf(text, resetText(win.resetsAt, now)).filter { it.isNotEmpty() }.joinToString(", ")
