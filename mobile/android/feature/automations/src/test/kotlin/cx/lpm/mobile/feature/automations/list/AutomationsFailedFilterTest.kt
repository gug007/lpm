package cx.lpm.mobile.feature.automations.list

import cx.lpm.mobile.core.data.automations.AutomationsState
import cx.lpm.mobile.feature.automations.format.AutomationClock
import cx.lpm.mobile.feature.automations.format.AutomationRowAction
import cx.lpm.mobile.feature.automations.job
import java.time.Instant
import java.time.ZoneOffset
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AutomationsFailedFilterTest {
    private val clock =
        AutomationClock(Instant.parse("2026-10-16T02:20:00Z"), ZoneOffset.UTC, Locale.US)

    private val broken = job(""""id":"broken","lastResult":"error","lastNote":"npm not found"""")
    private val slow = job(""""id":"slow","lastResult":"timed-out","unread":1""")
    private val fine = job(""""id":"fine","lastResult":"completed","unread":2""")
    private val off = job(""""id":"off","lastResult":"error","enabled":false""")
    private val state = AutomationsState(jobs = listOf(broken, slow, fine, off), loaded = true)

    private fun ids(s: AutomationsUiState) = (s.unread + s.read).map { it.job.id }

    @Test
    fun `failed rows are counted and marked for Retry`() {
        val all = state.listState(project = null, projectCount = 1, clock = clock)
        assertEquals(2, all.failedCount)
        assertEquals(AutomationListFilter.All, all.filter)
        assertEquals(4, all.allCount)
        assertEquals(listOf("slow", "fine", "broken", "off"), ids(all))
        assertEquals(emptyList<String>(), all.hiddenUnread.map { it.id })
        assertEquals(
            mapOf("slow" to true, "broken" to true, "fine" to false, "off" to false),
            (all.unread + all.read).associate {
                it.job.id to (it.action == AutomationRowAction.Retry)
            }
        )
        assertEquals("Problem during the run · npm not found", all.read.first().status)
        assertEquals("2 new messages · Every day at 03:00", all.unread[1].status)
    }

    @Test
    fun `questions then broken setups lead, and failed counts what can't run and failed checks`() {
        val ask = """"ask":{"id":"q","questions":[{"id":"1","text":"Ship it?"}]}"""
        val checksFailed = """"lastResult":"completed","lastVerified":false"""
        val list = AutomationsState(
            jobs = listOf(
                job(""""id":"unread","lastRunAt":900,"unread":2"""),
                job(""""id":"failed","lastRunAt":800,"lastResult":"error""""),
                job(""""id":"checks","lastRunAt":700,$checksFailed"""),
                job(""""id":"broken","valid":false"""),
                job(""""id":"waiting","lastRunAt":100,$ask""")
            ),
            loaded = true
        ).listState(project = null, projectCount = 1, clock = clock)
        assertEquals(listOf("waiting", "broken"), list.pressing.map { it.job.id })
        assertEquals(listOf("unread"), list.unread.map { it.job.id })
        assertEquals(listOf("failed", "checks"), list.read.map { it.job.id })
        assertEquals(1, list.needsCount)
        assertEquals(3, list.failedCount)
        assertEquals(
            listOf("On hold until you answer", null),
            list.pressing.map { it.hold }
        )
    }

    @Test
    fun `the filter keeps only failed rows and lets go once none are left`() {
        val failed = state.listState(null, 1, clock, AutomationListFilter.Failed)
        assertEquals(AutomationListFilter.Failed, failed.filter)
        assertEquals(listOf("slow"), failed.unread.map { it.job.id })
        assertEquals(listOf("broken"), failed.read.map { it.job.id })
        assertEquals(
            "Mark all read still reads it",
            listOf("fine"),
            failed.hiddenUnread.map {
                it.id
            }
        )
        assertTrue(failed.anyUnread)

        val healed = AutomationsState(jobs = listOf(fine, off), loaded = true)
            .listState(null, 1, clock, AutomationListFilter.Failed)
        assertEquals(0, healed.failedCount)
        assertEquals(AutomationListFilter.All, healed.filter)
        assertEquals(emptyList<AutomationListFilter>(), healed.filters)
        assertEquals(listOf("fine", "off"), ids(healed))
    }
}
