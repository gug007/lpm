package cx.lpm.mobile.core.data.automations

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.long
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Pausing them all, making and removing one, and what a finished run goes on to. */
@OptIn(ExperimentalCoroutinesApi::class)
class AutomationsEditingTest {
    private fun jobsFrame(more: String = "") =
        """{"t":"jobs","ok":true,"missingAgents":["codex"],"jobs":[""" +
            """{"id":"nightly","project":"storefront","source":"project","unread":2,""" +
            """"valid":true,"enabled":true,"schedule":{"mode":"calendar"},""" +
            """"targets":["storefront","blog"]$more}]}"""

    private fun TestScope.ready(
        features: List<String> = listOf(LpmClient.PAUSE_JOBS_FEATURE)
    ): Pair<SessionHarness, FakeSocket> {
        val h = SessionHarness(this)
        val socket = h.connectReady(features)
        socket.receive(jobsFrame())
        testScheduler.runCurrent()
        return h to socket
    }

    private val SessionHarness.store: AutomationsStore get() = session.store()

    private val SessionHarness.state get() = store.state.value

    @Test
    fun `only a Mac that can pause them all is asked to`() = runTest {
        val (h, _) = ready(features = emptyList())
        assertFalse(h.state.pausable(1))
        assertEquals(listOf("codex"), h.state.missingAgents)
    }

    @Test
    fun `a pause is out until the Mac answers it`() = runTest {
        val (h, socket) = ready()
        assertTrue(h.state.pausable(1))
        h.store.pauseAll(until = 1_700)
        testScheduler.runCurrent()
        assertTrue(h.state.pausing)
        assertEquals(1_700L, socket.sentOf("pauseJobs").single().long("until"))

        socket.receive("""{"t":"pauseJobs","ok":true}""")
        socket.receive(jobsFrame(""","paused":{"until":1700}"""))
        testScheduler.runCurrent()
        assertFalse(h.state.pausing)
        assertEquals(1_700L, h.state.pause(1_000)?.until)
        assertFalse(h.state.pausable(1_000))
        assertNull(h.state.pause(1_700))

        h.store.resumeAll()
        socket.receive("""{"t":"resumeJobs","ok":false,"error":"no"}""")
        testScheduler.runCurrent()
        assertFalse(h.state.pausing)
        assertEquals("no", h.state.error)
    }

    @Test
    fun `a new automation is offered to run once the Mac has saved it`() = runTest {
        val (h, socket) = ready()
        h.store.create("docs", buildJsonObject { put("label", "Docs") })
        testScheduler.runCurrent()
        assertNull(h.state.created)
        assertEquals("global", socket.sentOf("saveJob").single().string("source"))

        socket.receive("""{"t":"saveJob","ok":true,"id":"docs"}""")
        testScheduler.runCurrent()
        assertEquals(AutomationCreated("docs", "Docs"), h.state.created)
        h.store.dismissCreated()
        assertNull(h.state.created)
    }

    @Test
    fun `an edit saved is no new automation`() = runTest {
        val (h, socket) = ready()
        h.store.create("docs", buildJsonObject { put("label", "Docs") })
        socket.receive("""{"t":"saveJob","ok":false,"id":"docs","error":"Taken"}""")
        testScheduler.runCurrent()
        assertEquals("Taken", h.state.mutationError)

        h.store.saveJob("docs", "global", "", buildJsonObject { put("label", "Docs") })
        socket.receive("""{"t":"saveJob","ok":true,"id":"docs"}""")
        testScheduler.runCurrent()
        assertNull(h.state.created)
    }

    @Test
    fun `one that can't be removed from the list says so there`() = runTest {
        val (h, socket) = ready()
        h.store.remove(h.state.jobs.single(), copies = true)
        testScheduler.runCurrent()
        assertEquals("storefront", socket.sentOf("deleteJob").single().string("project"))
        socket.receive("""{"t":"deleteJob","ok":false,"id":"nightly","error":"Read-only"}""")
        testScheduler.runCurrent()
        assertEquals("Read-only", h.state.error)
        assertNull(h.state.mutationError)
        assertFalse(h.state.removing)

        h.store.remove(h.state.jobs.single(), copies = false)
        socket.receive("""{"t":"deleteJob","ok":true,"id":"nightly"}""")
        testScheduler.runCurrent()
        assertFalse(h.state.removing)
    }

    @Test
    fun `a run again, a read and a run carried on stay in their project`() = runTest {
        val (h, socket) = ready()
        val job = h.state.jobs.single()
        h.store.run(job, "blog")
        h.store.markSeen(job, upTo = 7, project = "blog")
        h.store.continueRun(job, "blog", at = 7)
        testScheduler.runCurrent()
        assertEquals(listOf("blog"), socket.sentOf("runJob").map { it.string("project") })
        assertEquals(listOf("blog"), socket.sentOf("markJobSeen").map { it.string("project") })
        assertEquals(7L, socket.sentOf("continueJobRun").single().long("at"))
        assertTrue(automationKey("blog", "nightly") in h.state.pending)

        socket.receive("""{"t":"continueJobRun","project":"blog","jobId":"nightly","ok":true}""")
        testScheduler.runCurrent()
        assertTrue(h.state.pending.isEmpty())
    }
}
