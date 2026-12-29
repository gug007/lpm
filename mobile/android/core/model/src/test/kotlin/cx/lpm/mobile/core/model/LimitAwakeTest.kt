package cx.lpm.mobile.core.model

import java.time.Duration
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Whether the Mac is awake for what continues at a limit's reset. */
class LimitAwakeTest {
    private val now = Instant.ofEpochSecond(1_800_000_000)
    private val at = now.plus(Duration.ofHours(3))

    private fun state(
        mode: MacKeepAwake.Mode,
        power: MacKeepAwake.Power = MacKeepAwake.Power.Awake,
        supported: Boolean = true
    ) = MacKeepAwake(supported, mode, mode != MacKeepAwake.Mode.Off, 0, null, 5, 20, power)

    @Test
    fun `Keep awake is offered until it covers the reset`() {
        fun need(s: MacKeepAwake, endsAt: Instant? = null, at: Instant = this.at) =
            LimitAwake.need(s, endsAt, at, now)
        val off = state(MacKeepAwake.Mode.Off)
        val timed = state(MacKeepAwake.Mode.Timed)
        assertEquals(LimitAwake.Need.Hold, need(off))
        assertEquals(LimitAwake.Need.Hold, need(state(MacKeepAwake.Mode.Agents)))
        assertEquals(LimitAwake.Need.Hold, need(timed, endsAt = at.minusSeconds(60)))
        assertNull(need(timed, endsAt = at))
        assertNull(need(state(MacKeepAwake.Mode.Always)))
        assertEquals(
            LimitAwake.Need.Stopped,
            need(state(MacKeepAwake.Mode.Always, MacKeepAwake.Power.Battery))
        )
        assertNull(need(off, at = now.plus(Duration.ofMinutes(20))))
        assertEquals(LimitAwake.Need.Say, need(off, at = now.plus(Duration.ofDays(6))))
        assertEquals(
            LimitAwake.Need.Say,
            need(state(MacKeepAwake.Mode.Off, supported = false))
        )
        assertEquals(185, LimitAwake.minutes(at, now))
        assertTrue(LimitAwake.heldWords("your Mac").startsWith("Your Mac stays awake until then."))
    }
}
