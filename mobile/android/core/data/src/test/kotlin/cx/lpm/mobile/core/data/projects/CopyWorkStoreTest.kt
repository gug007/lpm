package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.CopyMergeOutcome
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class CopyWorkStoreTest {
    private fun TestScope.settle() = testScheduler.runCurrent()

    private val SessionHarness.work: CopyWorkStore get() = session.store()

    private val features = listOf(LpmClient.COPY_SETUP_FEATURE, LpmClient.COPY_MERGE_FEATURE)

    private fun FakeSocket.projects(settingUp: Boolean = false) {
        val setup = if (settingUp) ""","setup":{"command":"npm ci","startedAt":1}""" else ""
        receive(
            """{"t":"projects","projects":[{"name":"shop"},
                {"name":"a","label":"A","parentName":"shop"$setup}]}"""
        )
    }

    private fun FakeSocket.merged(rest: String) =
        receive("""{"t":"copyMergeInto","project":"a",$rest}""")

    @Test
    fun `a merge ends once and is told from conflicts`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features)
        socket.projects()
        socket.receive(
            """{"t":"copyMerge","project":"a","ok":true,
                "merge":{"into":"main","commits":2,"uncommitted":1}}"""
        )
        settle()
        repeat(2) { h.work.merge("a") }
        settle()
        assertEquals("a", socket.sentOf("copyMergeInto").single().string("project"))
        socket.merged(""""ok":true""")
        settle()
        assertFalse("a" in h.work.state.value.merging)
        fun outcome() = h.work.state.value.outcomes["a"]
        assertEquals(
            CopyMergeOutcome.Merged(
                "1 file with changes that aren't committed stays in the copy only."
            ),
            outcome()
        )
        socket.merged(""""ok":false,"error":"CONFLICT","conflicts":true""")
        settle()
        assertEquals(CopyMergeOutcome.Conflicts, outcome())
        socket.merged(""""ok":false,"error":"No"""")
        settle()
        assertEquals(CopyMergeOutcome.Failed("No"), outcome())
        h.work.outcomeRead("a")
        assertEquals(null, outcome())
    }

    @Test
    fun `the output is read again only while it's on screen`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features)
        socket.projects(settingUp = true)
        settle()
        h.work.read("a")
        socket.receive("""{"t":"copySetupOutput","project":"a","ok":true,"output":"one"}""")
        socket.receive("""{"t":"copySetupMore","project":"a"}""")
        settle()
        assertEquals("one", h.work.state.value.output["a"])
        assertEquals(2, socket.sentOf("copySetupOutput").size)

        h.work.stop("a")
        assertTrue("a" in h.work.state.value.stopping)
        socket.projects()
        settle()
        assertFalse("a" in h.work.state.value.stopping)
        assertEquals("kept for who reads it", "one", h.work.state.value.output["a"])
        h.work.stopReading("a")
        socket.receive("""{"t":"copySetupMore","project":"a"}""")
        settle()
        assertEquals(2, socket.sentOf("copySetupOutput").size)
    }

    @Test
    fun `a copy being set up can't be started yet`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features)
        socket.projects(settingUp = true)
        settle()
        h.projects.startProject(h.projects.state.value.project("a")!!, "")
        h.projects.toggleService("a", "web")
        settle()
        assertTrue(socket.sentOf("start").isEmpty())
        assertTrue(socket.sentOf("toggleService").isEmpty())
        assertEquals(
            "A is still being set up. Start it once that's done.",
            h.session.alerts.alerts.value.notice
        )
    }

    @Test
    fun `a Mac that can't merge copies isn't asked`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        h.work.look("a")
        settle()
        assertFalse(h.work.canReadSetup)
        assertTrue(socket.sentOf("copyMerge").isEmpty())
    }
}
