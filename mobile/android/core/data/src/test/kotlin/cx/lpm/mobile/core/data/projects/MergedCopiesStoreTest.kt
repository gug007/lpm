package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.offeredToRemove
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class MergedCopiesStoreTest {
    private fun TestScope.settle() = testScheduler.runCurrent()

    private val SessionHarness.merged: MergedCopiesStore get() = session.store()

    private val SessionHarness.offered: List<String>
        get() = projects.state.value.projects
            .offeredToRemove(merged.state.value.copies, merged.state.value.dismissed)
            .map { it.name }

    private fun FakeSocket.projects() = receive(
        """{"t":"projects","projects":[{"name":"shop"},
            {"name":"done","parentName":"shop"},{"name":"also","parentName":"shop"},
            {"name":"edited","parentName":"shop"},{"name":"open","parentName":"shop"},
            {"name":"busy","parentName":"shop",
             "statusEntries":[{"key":"claude_code","value":"Running"}]}]}"""
    )

    private fun FakeSocket.merged(also: Int = 8) = receive(
        """{"t":"mergedCopies","copies":[
            {"project":"done","number":7,"title":"Fix","clean":true},
            {"project":"also","number":$also,"title":"","clean":true},
            {"project":"edited","number":9,"title":"","clean":false},
            {"project":"busy","number":10,"title":"","clean":true}]}"""
    )

    @Test
    fun `clean copies at rest are offered until put off for that pull request`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.MERGED_COPIES_FEATURE))
        socket.projects()
        h.merged.ask(fresh = "done")
        settle()
        assertEquals("done", socket.sentOf("mergedCopies").single().string("fresh"))
        socket.merged()
        settle()
        assertEquals(listOf("done", "also"), h.offered)

        h.merged.dismiss(h.projects.state.value.projects.filter { it.name == "also" })
        assertEquals(listOf("done"), h.offered)
        socket.merged()
        settle()
        assertEquals("kept on the phone", listOf("done"), h.offered)
        socket.merged(also = 11)
        settle()
        assertEquals("a new pull request asks again", listOf("done", "also"), h.offered)
    }

    @Test
    fun `several go in one request and leave the offer at once`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.MERGED_COPIES_FEATURE))
        socket.projects()
        socket.merged()
        settle()
        val copies = h.projects.state.value.projects.filter { it.name in h.offered }
        h.merged.remove(copies, keepsBranch = false)
        settle()
        assertTrue(h.offered.isEmpty())
        assertEquals("""["done","also"]""", socket.sentOf("remove").single()["names"].toString())
    }

    @Test
    fun `a lone worktree's branch can stay`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.MERGED_COPIES_FEATURE))
        socket.projects()
        settle()
        val done = h.projects.state.value.project("done")!!
        h.merged.remove(listOf(done), keepsBranch = true)
        settle()
        val sent = socket.sentOf("remove").single()
        assertEquals("done", sent.string("name"))
        assertEquals(true, sent.bool("keepBranch"))
    }

    @Test
    fun `the list coming back within a minute keeps the answer it has`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.MERGED_COPIES_FEATURE))
        fun asks() = socket.sentOf("mergedCopies").size
        val before = asks()
        socket.merged()
        settle()
        h.merged.ask()
        settle()
        assertEquals(before, asks())
        h.merged.ask(fresh = "done")
        settle()
        assertEquals("one merged from here is looked up at once", before + 1, asks())
        repeat(60) {
            testScheduler.advanceTimeBy(1_000)
            settle()
            // An unanswered ping would have the link hang up.
            socket.receive("""{"t":"pong"}""")
        }
        h.merged.ask()
        settle()
        assertEquals(before + 2, asks())
    }

    @Test
    fun `copies about to be removed are looked up at once, one not known to be merged by name`() =
        runTest {
            val h = SessionHarness(this)
            val socket = h.connectReady(listOf(LpmClient.MERGED_COPIES_FEATURE))
            socket.projects()
            socket.merged()
            settle()
            val answers = h.merged.state.value.answers
            assertTrue(h.merged.lookAgain(listOf("done", "open")))
            settle()
            assertEquals("open", socket.sentOf("mergedCopies").last().string("fresh"))
            socket.merged()
            settle()
            assertEquals(answers + 1, h.merged.state.value.answers)

            val done = h.projects.state.value.project("done")!!
            h.merged.remove(listOf(done), keepsBranch = false)
            assertEquals(mapOf("done" to "shop"), h.projects.state.value.removedHere)
        }

    @Test
    fun `a Mac that can't tell isn't asked`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(emptyList())
        h.merged.ask()
        settle()
        assertFalse(h.merged.lookAgain(listOf("done")))
        settle()
        assertTrue(socket.sentOf("mergedCopies").isEmpty())
    }
}
