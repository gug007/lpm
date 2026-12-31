package cx.lpm.mobile.core.data.mac

import cx.lpm.mobile.core.model.LimitAwake
import cx.lpm.mobile.core.model.MacKeepAwake
import java.time.Duration
import java.time.Instant
import kotlin.math.ceil

/*
 * Keep awake started from a limit bar for what continues at the reset, and put back as it
 * was when that is canceled.
 */

/** How far the end can move and still be the one the bar set. */
private val Moved = Duration.ofMinutes(2)

/** Keeps the Mac awake until [id] goes out at [at]. */
fun KeepAwakeStore.hold(id: String, at: Instant, now: Instant) {
    val current = state.value
    val before = current.keepAwake ?: return
    val minutes = LimitAwake.minutes(at, now)
    val until = now.plus(Duration.ofMinutes(minutes.toLong()))
    setHeld(id, LimitAwake.Before(before.mode, current.endsAt, until, before.agentsAfter))
    set(MacKeepAwake.Mode.Timed, minutes)
}

/**
 * [id] won't go out: back to what it was, unless it was changed since or something else,
 * [waiting] for these unix millis, still needs it.
 */
fun KeepAwakeStore.release(id: String, waiting: List<Long>, now: Instant) {
    val current = state.value
    val before = current.held[id] ?: return
    setHeld(id, null)
    val needed = waiting.map(Instant::ofEpochMilli).any { it > now && it <= before.until }
    val endsAt = current.endsAt
    if (needed || current.keepAwake?.mode != MacKeepAwake.Mode.Timed || endsAt == null) return
    if (Duration.between(before.until, endsAt).abs() > Moved) return
    if (before.mode != MacKeepAwake.Mode.Timed) return set(before.mode)
    val left = Duration.between(now, before.endsAt ?: now).toMillis()
    if (left > 0) {
        set(MacKeepAwake.Mode.Timed, ceil(left / 60_000.0).toInt())
    } else {
        set(if (before.agentsAfter) MacKeepAwake.Mode.Agents else MacKeepAwake.Mode.Off)
    }
}
