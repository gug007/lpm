package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class GitStoreTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun FakeSocket.snapshot(files: Int) {
        val list = (1..files).joinToString(",") { """{"path":"f$it.ts","status":"modified"}""" }
        receive(
            """{"t":"git","ok":true,"project":"storefront","isRepo":true,""" +
                """"branch":"main","ghCli":true,"files":[$list]}"""
        )
    }

    @Test
    fun `a load lands as the project's snapshot and its changed count`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.load("storefront")
        git.load("storefront")
        assertEquals(1, socket.sentOf("git").size)
        assertTrue("storefront" in git.state.value.loading)

        socket.snapshot(files = 4)
        settle()
        val state = git.state.value
        assertEquals(4, state.changedCount("storefront"))
        assertEquals("main", state.snapshots.getValue("storefront").branch)
        assertTrue(state.loading.isEmpty())
    }

    @Test
    fun `a load without an answer is told from the snapshot still held`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        fun failed() = "storefront" in git.state.value.loadFailed
        git.load("storefront")
        socket.snapshot(files = 4)
        settle()
        assertFalse(failed())

        git.load("storefront")
        settle(25_001)
        assertTrue(failed())
        assertEquals(4, git.state.value.changedCount("storefront"))
        assertNull(git.state.value.loadError["storefront"])

        git.load("storefront")
        assertFalse("while it is asked again", failed())
        socket.receive("""{"t":"git","ok":false,"project":"storefront","error":"gone"}""")
        settle()
        assertTrue(failed())
        assertEquals(4, git.state.value.changedCount("storefront"))

        git.load("storefront")
        socket.snapshot(files = 0)
        settle()
        assertFalse(failed())
    }

    @Test
    fun `a pull spins, then announces itself and reloads`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.pull("storefront")
        assertTrue("storefront" in git.state.value.pulling)
        assertEquals(1, socket.sentOf("gitPull").size)

        socket.receive("""{"t":"gitPull","ok":true,"project":"storefront"}""")
        settle()
        assertTrue(git.state.value.pulling.isEmpty())
        assertEquals("Pulled", git.state.value.notice["storefront"]?.text)
        assertEquals(1, socket.sentOf("git").size)
        settle(2_001)
        assertNull(git.state.value.notice["storefront"])
    }

    @Test
    fun `a pull that left conflicts says so and reloads`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.pull("storefront")
        val error = "Pulled, but 2 files have merge conflicts."
        socket.receive("""{"t":"gitPull","ok":false,"project":"storefront","error":"$error"}""")
        settle()
        assertEquals(
            GitOpError("Pulled with conflicts", error, conflicts = GitOpError.Conflicts.Landed),
            git.state.value.opError["storefront"]
        )
        assertNull(git.state.value.notice["storefront"])
        assertEquals(1, socket.sentOf("git").size)

        git.pull("storefront")
        socket.receive("""{"t":"gitPull","ok":false,"project":"storefront","error":"diverged"}""")
        settle()
        assertEquals(GitOpError("Pull failed", "diverged"), git.state.value.opError["storefront"])
        assertEquals(1, socket.sentOf("git").size)
    }

    @Test
    fun `a failed push surfaces what Git said`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.push("storefront")
        socket.receive("""{"t":"gitPush","ok":false,"project":"storefront","error":"rejected"}""")
        settle()
        assertEquals(GitOpError("Push failed", "rejected"), git.state.value.opError["storefront"])
        git.dismissOpError("storefront")
        assertTrue(git.state.value.opError.isEmpty())
    }

    @Test
    fun `a fetch the Mac never answers times out`() = runTest {
        val h = SessionHarness(this)
        h.connectReady()
        val git = h.session.store<GitStore>()
        git.fetch("storefront")
        settle(119_000)
        assertTrue("storefront" in git.state.value.fetching)
        settle(1_001)
        assertTrue(git.state.value.fetching.isEmpty())
        assertEquals("Fetch failed", git.state.value.opError["storefront"]?.title)
    }

    @Test
    fun `a burst of git-changed pushes reloads once`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        repeat(3) { socket.receive("""{"t":"git-changed","project":"storefront"}""") }
        settle(400)
        assertTrue(socket.sentOf("git").isEmpty())
        settle(200)
        assertEquals(1, socket.sentOf("git").size)
    }

    @Test
    fun `a terminal header keeps the Mac watching once the review screen closes`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.follow("storefront")
        git.follow("storefront")
        assertEquals(1, socket.sentOf("gitWatch").size)
        assertEquals(1, socket.sentOf("git").size)

        git.watch("storefront")
        git.unwatch("storefront")
        git.unfollow("storefront")
        assertTrue(socket.sentOf("gitUnwatch").isEmpty())

        git.unfollow("storefront")
        assertEquals(1, socket.sentOf("gitUnwatch").size)
    }

    @Test
    fun `a snapshot carries the lines its changes add and remove`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.load("storefront")
        socket.receive(
            """{"t":"git","ok":true,"project":"storefront","isRepo":true,"files":[],""" +
                """"linesAdded":656,"linesRemoved":187}"""
        )
        settle()
        val snapshot = git.state.value.snapshots.getValue("storefront")
        assertEquals(656, snapshot.linesAdded)
        assertEquals(187, snapshot.linesRemoved)
        socket.snapshot(files = 1)
        settle()
        assertNull(git.state.value.snapshots.getValue("storefront").linesAdded)
    }
}
