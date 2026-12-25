package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationHistoryEntry
import cx.lpm.mobile.core.model.AutomationRunHere
import cx.lpm.mobile.core.model.runHere
import cx.lpm.mobile.feature.automations.entry
import cx.lpm.mobile.feature.automations.job
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * A reply under way shows once at the end of its conversation, whoever sent it, until its
 * answer is in the history (iOS `AutomationReplyTests`).
 */
class AutomationReplyTest {
    private val root = entry(100, """"output":"Bumped","session":"s"""")
    private val answer = entry(300, """"output":"Yes","follows":100,"question":"Is it safe?"""")
    private val reply = AutomationReply("Is it safe?", 100)

    private fun thread(vararg entries: AutomationHistoryEntry) =
        automationThreads(entries.toList()).first()

    private fun here(run: String?, running: Boolean = true): AutomationRunHere {
        val live = run?.let { ""","liveRuns":[{"project":"storefront","since":200$it}]""" }
        return job(""""running":$running${live.orEmpty()}""").runHere("storefront")
    }

    private fun scene(here: AutomationRunHere, reads: Int, vararg entries: AutomationHistoryEntry) =
        AutomationReplyScene.of(thread(*entries), here, reads)

    private val replying = here(""","follows":100,"question":"Is it safe?"""")
    private val idle = here(null, running = false)
    private val olderMac = here(null)

    @Test
    fun `a reply sent from elsewhere, or before reopening, shows`() {
        val now = scene(replying, 1, root)
        assertEquals(reply, AutomationReplyWatch().seeing(now).reply(now))
        assertEquals(200L, replying.since)
    }

    @Test
    fun `a reply sent here shows once as the Mac takes it over`() {
        var watch = AutomationReplyWatch.sending("Is it safe?", thread(root))
        assertEquals(reply, watch.reply(scene(idle, 1, root)))
        watch = watch.seeing(scene(replying, 1, root))
        assertEquals(reply, watch.reply(scene(replying, 1, root)))
        // The answer is in the history while the row still says it runs.
        assertNull(watch.reply(scene(replying, 2, root, answer)))
        watch = watch.seeing(scene(idle, 2, root, answer))
        assertNull(watch.reply(scene(idle, 2, root, answer)))
    }

    @Test
    fun `an ended reply stays until its answer is read`() {
        val watch = AutomationReplyWatch()
            .seeing(scene(replying, 1, root))
            .seeing(scene(idle, 1, root))
        assertNotNull(watch.reply(scene(idle, 1, root)))
        assertNull(watch.reply(scene(idle, 2, root, answer)))
    }

    @Test
    fun `a stopped reply that left nothing goes away`() {
        val watch = AutomationReplyWatch.sending("Is it safe?", thread(root))
            .seeing(scene(replying, 1, root))
            .seeing(scene(idle, 1, root))
            .seeing(scene(idle, 2, root))
        assertNull(watch.reply(scene(idle, 2, root)))
    }

    @Test
    fun `a refused reply goes away`() {
        val watch = AutomationReplyWatch.sending("Is it safe?", thread(root)).failed()
        assertNull(watch.reply(scene(idle, 1, root)))
    }

    @Test
    fun `another run is not this conversation's`() {
        for (other in listOf(here(""), here(""","follows":50,"question":"And that?""""))) {
            val now = scene(other, 1, root)
            assertNull(now.live)
            assertNull(AutomationReplyWatch().seeing(now).reply(now))
            assertNull(automationThreadAnswered(other.run, listOf(thread(root))))
        }
    }

    @Test
    fun `an older Mac keeps what was sent until the next message`() {
        val plain = entry(300, """"output":"Yes","resumed":"s"""")
        val watch = AutomationReplyWatch.sending("Is it safe?", thread(root))
            .seeing(scene(olderMac, 1, root))
        assertEquals(reply, watch.reply(scene(olderMac, 1, root)))
        val ended = watch.seeing(scene(idle, 1, root))
        assertNotNull(ended.reply(scene(idle, 1, root)))
        assertNull(ended.reply(scene(idle, 2, root, plain)))
    }

    @Test
    fun `an older Mac's run names no reply`() {
        val now = scene(olderMac, 1, root)
        assertNull(now.live)
        assertNull(AutomationReplyWatch().seeing(now).reply(now))
    }
}
