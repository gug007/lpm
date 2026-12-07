package cx.lpm.mobile.core.data.push

import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RemindLaterTest {
    private fun at(hour: Int, minute: Int = 0) =
        ZonedDateTime.of(2026, 12, 7, hour, minute, 0, 0, ZoneId.of("Europe/Madrid"))

    @Test
    fun anHourIsAnHour() {
        assertEquals(at(10, 41), RemindLater.Hour.at(at(9, 41)))
    }

    @Test
    fun tonightIsEightInTheEveningWhileThatIsAnHourAway() {
        assertEquals(at(20), RemindLater.Tonight.at(at(9, 41)))
        assertEquals(at(20), RemindLater.Tonight.at(at(19)))
    }

    @Test
    fun tonightIsThreeHoursOnOnceEightIsTooClose() {
        assertEquals(at(22, 30), RemindLater.Tonight.at(at(19, 30)))
        assertEquals(at(21).plusHours(3), RemindLater.Tonight.at(at(21)))
    }

    @Test
    fun buttonsAreKnownByTheirWireNames() {
        RemindLater.entries.forEach { assertEquals(it, RemindLater.of(it.wire)) }
        assertNull(RemindLater.of("allow"))
    }

    @Test
    fun oneReminderPerWait() {
        assertEquals(
            "lpm.remind|mac|storefront|claude_code_t1",
            RemindLater.id("mac", "storefront", "claude_code_t1")
        )
        assertEquals("lpm.remind||storefront|k", RemindLater.id(null, "storefront", "k"))
    }
}

class PendingRemindersTest {
    private fun reminder(
        key: String,
        project: String = "storefront",
        status: String = "Waiting",
        ts: Long? = 100,
        serverId: String? = "mac"
    ) = PendingReminder(
        RemindLater.id(serverId, project, key),
        project,
        key,
        status,
        ts,
        serverId,
        0
    )

    private val live = mapOf(
        "storefront" to mapOf(
            "waits" to LiveStatus("Waiting", 100),
            "works" to LiveStatus("Running", 200),
            "again" to LiveStatus("Waiting", 300)
        )
    )

    @Test
    fun aWaitThatStillStandsKeepsItsReminder() {
        assertEquals(
            emptyList<String>(),
            PendingReminders.stale(listOf(reminder("waits")), live, "mac")
        )
    }

    @Test
    fun aWaitThatIsOverLosesItsReminder() {
        val over = listOf(reminder("gone"), reminder("works"), reminder("again"))
        assertEquals(over.map { it.id }, PendingReminders.stale(over, live, "mac"))
    }

    @Test
    fun onlyTheActiveMacsProjectsAreJudged() {
        assertEquals(
            emptyList<String>(),
            PendingReminders.stale(listOf(reminder("gone", serverId = "other")), live, "mac")
        )
        assertEquals(
            emptyList<String>(),
            PendingReminders.stale(listOf(reminder("gone", project = "blog")), live, "mac")
        )
        val unnamed = reminder("gone", serverId = null)
        assertEquals(listOf(unnamed.id), PendingReminders.stale(listOf(unnamed), live, "mac"))
    }

    @Test
    fun aReminderWithNoReportTimeGoesByItsStateAlone() {
        assertEquals(
            emptyList<String>(),
            PendingReminders.stale(listOf(reminder("again", ts = null)), live, "mac")
        )
    }

    @Test
    fun aWithdrawalCancelsTheRemindersItNamesFromItsMac() {
        val named = reminder("waits")
        val other = reminder("waits", serverId = "other")
        val clear = PushClear("mac", setOf(StatusIdentity("storefront", "waits")))
        assertEquals(listOf(named.id), PendingReminders.cleared(listOf(named, other), clear))
    }
}
