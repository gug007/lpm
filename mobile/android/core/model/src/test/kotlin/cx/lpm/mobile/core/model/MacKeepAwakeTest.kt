package cx.lpm.mobile.core.model

import java.time.Instant
import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MacKeepAwakeTest {
    private fun obj(json: String): JsonObject = Json.parseToJsonElement(json).jsonObject

    private val base = MacKeepAwake(
        supported = true,
        mode = MacKeepAwake.Mode.Off,
        active = false,
        agents = 0,
        endsIn = null,
        tailMinutes = 5,
        floor = 20,
        power = MacKeepAwake.Power.Idle
    )
    private val zone = ZoneId.of("UTC")
    private val now = Instant.parse("2026-11-02T14:00:00Z")

    @Test
    fun parsesTheStateAndFillsWhatAnOlderMacLeavesOut() {
        val parsed = MacKeepAwake.parse(
            obj("""{"mode":"timed","active":true,"endsIn":5400000,"power":"low","floor":30}""")
        )
        assertEquals(
            base.copy(
                mode = MacKeepAwake.Mode.Timed,
                active = true,
                endsIn = 5_400_000,
                floor = 30,
                power = MacKeepAwake.Power.Low
            ),
            parsed
        )
        assertNull(MacKeepAwake.parse(obj("""{"mode":"forever"}""")))
        assertNull(MacKeepAwake.parse(obj("""{}""")))
    }

    @Test
    fun countsDownAndSpellsLengths() {
        assertEquals("4:32", MacKeepAwake.clock(272.0))
        assertEquals("0:01", MacKeepAwake.clock(0.2))
        assertEquals("1:29:58", MacKeepAwake.clock(89 * 60 + 58.0))
        assertEquals("45 min", MacKeepAwake.span(45))
        assertEquals("2 h", MacKeepAwake.span(120))
        assertEquals("1 h 30 min", MacKeepAwake.span(90))
        assertEquals("For 30 Minutes", MacKeepAwake.presetTitle(30))
        assertEquals("For 1 Hour", MacKeepAwake.presetTitle(60))
        assertEquals("For 8 Hours", MacKeepAwake.presetTitle(480))
    }

    @Test
    fun extensionsAddHalfAnHourToTwoHours() {
        assertEquals(
            listOf("Add 30 Minutes", "Add 1 Hour", "Add 2 Hours"),
            MacKeepAwake.EXTENSIONS.map(MacKeepAwake::extendTitle)
        )
    }

    @Test
    fun untilATimeIsTodayWhileItIsAheadOtherwiseTomorrow() {
        val ny = ZoneId.of("America/New_York")
        fun next(hour: Int, minute: Int, at: String) =
            MacKeepAwake.nextTime(hour, minute, Instant.parse(at), ny).toOffsetDateTime().toString()
        assertEquals("2026-11-21T18:00-05:00", next(18, 0, "2026-11-21T19:00:30Z"))
        assertEquals("2026-11-22T18:00-05:00", next(18, 0, "2026-11-21T23:00:30Z"))
        assertEquals("2026-11-22T18:00-05:00", next(18, 0, "2026-11-21T23:00:00Z"))
        assertEquals("2026-11-22T09:00-05:00", next(9, 0, "2026-11-21T19:00:00Z"))
        assertEquals("2026-03-08T03:00-04:00", next(2, 30, "2026-03-08T05:00:00Z"))
        assertEquals("2026-11-01T01:30-04:00", next(1, 30, "2026-11-01T04:00:00Z"))
        assertEquals("2026-11-01T01:30-05:00", next(1, 30, "2026-11-01T05:45:00Z"))
    }

    @Test
    fun minutesUntilRoundUpAndStayWithinWhatTheMacTakes() {
        fun minutes(seconds: Long) = MacKeepAwake.minutesUntil(now.plusSeconds(seconds), now)
        assertEquals(240, minutes(4 * 3600))
        assertEquals(240, minutes(4 * 3600 - 30))
        assertEquals(241, minutes(4 * 3600 + 1))
        assertEquals(1, minutes(10))
        assertEquals(1, minutes(-60))
        assertEquals(MacKeepAwake.MAX_MINUTES, minutes(200L * 3600))
    }

    @Test
    fun badgeNamesTheAgentsThenTheCountdown() {
        assertNull(base.badge(null))
        val working = base.copy(mode = MacKeepAwake.Mode.Agents, active = true, agents = 2)
        assertEquals("2 agents", working.badge(null))
        val tail = base.copy(mode = MacKeepAwake.Mode.Agents, active = true)
        assertEquals("4:59", tail.badge(299.0))
        assertEquals("Agents", base.copy(mode = MacKeepAwake.Mode.Agents).badge(null))
        assertEquals("On", base.copy(mode = MacKeepAwake.Mode.Always, active = true).badge(null))
        val timed = base.copy(mode = MacKeepAwake.Mode.Timed, active = true)
        assertEquals("1h 42m", timed.badge(101 * 60.0 + 30))
        assertEquals("2h", timed.badge(7200.0))
        assertEquals("42m", timed.badge(41 * 60.0 + 30))
        assertEquals("10:00", timed.badge(600.0))
    }

    @Test
    fun lineSaysWhatHoldsAndForHowLong() {
        assertEquals("Sleeps on its usual schedule.", base.line(null, now, zone))
        assertEquals(
            "2 agents working. Stays awake 5 min after the last one finishes.",
            base.copy(
                mode = MacKeepAwake.Mode.Agents,
                active = true,
                agents = 2
            ).line(null, now, zone)
        )
        assertEquals(
            "Agents finished. Can sleep in 2:05 unless another one starts.",
            base.copy(mode = MacKeepAwake.Mode.Agents, active = true).line(125.0, now, zone)
        )
        assertEquals(
            "No agent is working. Stays awake when the next one starts.",
            base.copy(mode = MacKeepAwake.Mode.Agents).line(null, now, zone)
        )
        val timed = base.copy(mode = MacKeepAwake.Mode.Timed, active = true).line(5400.0, now, zone)
        assertTrue(timed, timed.startsWith("Awake until "))
        assertTrue(timed, timed.endsWith(" · 1 h 30 min left."))
        assertEquals(
            "Awake until you turn it off.",
            base.copy(mode = MacKeepAwake.Mode.Always, active = true).line(null, now, zone)
        )
    }

    @Test
    fun waitingAgentsAreToldFromThoseAtWork() {
        val agents = base.copy(
            mode = MacKeepAwake.Mode.Agents,
            active = true,
            power = MacKeepAwake.Power.Awake,
            countWaiting = true
        )
        fun MacKeepAwake.says(left: Double? = null) = line(left, now, zone)
        assertEquals(
            "2 agents working, 1 waiting for you. Stays awake 5 min after the last one finishes.",
            agents.copy(agents = 3, waiting = 1).says()
        )
        assertEquals(
            "1 agent waits for you. Stays awake 5 min after the last one finishes, " +
                "then goes to sleep.",
            agents.copy(agents = 1, waiting = 1, sleepAfter = true).says()
        )
        val left = agents.copy(waiting = 1, countWaiting = false)
        assertEquals(
            "1 agent waits for you. Can sleep in 3:41 unless you answer.",
            left.says(221.0)
        )
        assertEquals(
            "2 agents wait for you. Stays awake once one works again.",
            left.copy(waiting = 2).says()
        )
        assertEquals(
            "On battery, so Studio can sleep while 1 agent is working.",
            agents.copy(agents = 2, waiting = 1, power = MacKeepAwake.Power.Battery)
                .pausedNote("Studio")
        )
    }

    @Test
    fun aSetTimeSaysWhatComesAfterIt() {
        val timed = base.copy(
            mode = MacKeepAwake.Mode.Timed,
            active = true,
            agentsAfter = true,
            countWaiting = true
        )
        val line = timed.line(7200.0, now, zone)
        assertTrue(line, line.endsWith("2 h left, then while agents work."))
        assertEquals("then while agents work", timed.afterSetTime)
        assertEquals(MacKeepAwake.AFTER_USUAL, timed.copy(agentsAfter = false).afterSetTime)
        val older = base.copy(mode = MacKeepAwake.Mode.Agents)
        assertEquals(MacKeepAwake.AFTER_USUAL, older.afterSetTime)
    }

    @Test
    fun offNamesWhatStillHoldsIt() {
        fun MacKeepAwake.says() = line(null, now, zone)
        assertEquals(
            "Only remote control keeps it awake.",
            base.copy(reach = "phones").says()
        )
        val sharing = base.copy(sharing = true, power = MacKeepAwake.Power.Awake)
        assertEquals("Only a shared tab keeps it awake.", sharing.says())
        assertEquals(
            "Sleeps on its usual schedule.",
            sharing.copy(power = MacKeepAwake.Power.Battery).says()
        )
    }

    @Test
    fun pausedSaysWhyAndWhatItLeavesAtRisk() {
        val always = base.copy(mode = MacKeepAwake.Mode.Always, active = true)
        val low = always.copy(power = MacKeepAwake.Power.Low)
        val battery = always.copy(power = MacKeepAwake.Power.Battery)
        val failed = always.copy(power = MacKeepAwake.Power.Failed)
        assertEquals("Battery at 20% or less, so Studio can sleep.", low.pausedNote("Studio"))
        assertEquals(
            "On battery, so Studio can sleep while 2 agents are working.",
            battery.copy(mode = MacKeepAwake.Mode.Agents, agents = 2).pausedNote("Studio")
        )
        assertEquals(
            "On battery, so Studio can sleep while 1 agent is working.",
            battery.copy(agents = 1).pausedNote("Studio")
        )
        assertEquals(
            "Couldn't keep Studio awake. Turn it off and on to try again.",
            failed.copy(agents = 2).pausedNote("Studio")
        )
        assertEquals(
            "Turn on “On battery too” on the PC to keep it awake.",
            battery.batteryHint("PC")
        )
        assertNull(low.batteryHint("Mac"))
        assertEquals("Paused", battery.badge(null))
        assertFalse(battery.isOn)
    }

    @Test
    fun nothingIsPausedWhileItHoldsOrIsOff() {
        val always = base.copy(mode = MacKeepAwake.Mode.Always)
        assertNull(always.copy(power = MacKeepAwake.Power.Awake).pausedNote("Studio"))
        assertNull(base.copy(power = MacKeepAwake.Power.Battery).pausedNote("Studio"))
        assertNull(base.copy(power = MacKeepAwake.Power.Battery).badge(null))
        assertFalse(always.isOn)
        assertTrue(always.copy(active = true).isOn)
    }
}
