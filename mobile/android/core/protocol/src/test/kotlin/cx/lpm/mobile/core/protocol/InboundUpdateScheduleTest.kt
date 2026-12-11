package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.ScheduledUpdate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The install that waits on the Mac for its work to finish, and calling it off. */
class InboundUpdateScheduleTest {
    @Test
    fun scheduleFrames() {
        assertEquals(
            Inbound.UpdateScheduled(ScheduledUpdate("0.6.12", stable = false)),
            decode<Inbound.UpdateScheduled>(
                """{ "t": "updateScheduled",
                     "scheduled": { "version": "0.6.12", "stable": false, "waiting": "" } }"""
            )
        )
        assertNull(
            decode<Inbound.UpdateScheduled>("""{ "t": "updateScheduled", "scheduled": null }""")
                .scheduled
        )
        val scheduled = decode<Inbound.UpdateSchedule>(
            """{ "t": "updateSchedule", "ok": true, "scheduled":
                 { "version": "0.6.12", "stable": true, "waiting": "1 action in web" } }"""
        )
        assertEquals("1 action in web", scheduled.scheduled?.waiting)
        assertNull(scheduled.error)
        assertEquals(
            Inbound.UpdateSchedule(scheduled = null, error = "Already up to date"),
            decode<Inbound.UpdateSchedule>(
                """{ "t": "updateSchedule", "ok": false, "error": "Already up to date" }"""
            )
        )
        assertEquals(
            "The update couldn't be scheduled.",
            decode<Inbound.UpdateSchedule>("""{ "t": "updateSchedule", "ok": false }""").error
        )
        assertTrue(
            decode<Inbound.UpdateUnschedule>(
                """{ "t": "updateUnschedule", "ok": true, "cancelled": true }"""
            ).cancelled
        )
    }
}
