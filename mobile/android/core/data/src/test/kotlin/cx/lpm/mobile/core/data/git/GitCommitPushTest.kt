package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.data.testing.settleAlive
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class GitCommitPushTest {
    private fun FakeSocket.reply(t: String, fields: String) =
        receive("""{"t":"$t","project":"storefront",$fields}""")

    private fun TestScope.settle() = testScheduler.runCurrent()

    @Test
    fun `commit and push pushes once the commit lands, then ticks and announces both`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.commit("storefront", PendingCommit("feat: x", listOf("a.ts"), push = true))
        assertTrue("storefront" in git.state.value.commitPushing)
        assertEquals(1, socket.sentOf("gitCommit").size)
        assertTrue("nothing pushes before the commit lands", socket.sentOf("gitPush").isEmpty())

        socket.reply("gitCommit", """"ok":true""")
        settle()
        var state = git.state.value
        assertEquals(1, socket.sentOf("gitPush").size)
        assertTrue("storefront" in state.pushing)
        assertNull("the draft stays until the push finishes", state.commitTick["storefront"])
        assertNull(state.notice["storefront"])
        assertEquals("the commit refreshes the snapshot", 1, socket.sentOf("git").size)

        socket.reply("gitPush", """"ok":true""")
        settle()
        state = git.state.value
        assertTrue(state.commitPushing.isEmpty())
        assertTrue(state.pushing.isEmpty())
        assertEquals(1, state.commitTick["storefront"])
        assertEquals("Committed and pushed", state.notice["storefront"]?.text)
        assertNull(state.opError["storefront"])
    }

    @Test
    fun `a push that fails after the commit keeps the commit and says so`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.commit("storefront", PendingCommit("feat: x", listOf("a.ts"), push = true))
        socket.reply("gitCommit", """"ok":true""")
        settle()
        socket.reply("gitPush", """"ok":false,"error":"rejected: fetch first"""")
        settle()
        val state = git.state.value
        assertEquals(
            GitOpError(
                "Committed, but not pushed",
                "rejected: fetch first",
                GitOpError.Repush.Retry
            ),
            state.opError["storefront"]
        )
        assertEquals("the commit landed, so its draft clears", 1, state.commitTick["storefront"])
        assertTrue(state.commitPushing.isEmpty())

        git.push("storefront")
        socket.reply("gitPush", """"ok":true""")
        settle()
        assertEquals(
            "a push of its own reads as before",
            "Pushed",
            git.state.value.notice["storefront"]?.text
        )
        assertEquals(1, git.state.value.commitTick["storefront"])
    }

    /** A commit that is in, and the push under it that failed with [error]. */
    private fun TestScope.unpushed(error: String): Pair<GitStore, FakeSocket> {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.commit("storefront", PendingCommit("feat: x", listOf("a.ts"), push = true))
        socket.reply("gitCommit", """"ok":true""")
        settle()
        socket.reply("gitPush", """"ok":false,"error":"$error"""")
        settle()
        return git to socket
    }

    @Test
    fun `it says why on one line, over the rest of what Git said`() {
        val error = GitOpError.unpushed(
            """
            warning: something
            ssh: Could not resolve hostname github.com: nodename nor servname provided
            fatal: Could not read from remote repository.
            """.trimIndent()
        )
        assertEquals("Committed, but not pushed", error.title)
        assertEquals(
            """
            Could not resolve hostname github.com

            warning: something
            fatal: Could not read from remote repository.
            """.trimIndent(),
            error.message
        )
        assertEquals("Retry", error.repush?.label)
        assertEquals(
            "Could not resolve host: x",
            GitOpError.unpushed(
                "fatal: unable to access 'https://x/': Could not resolve host: x"
            ).message
        )
    }

    @Test
    fun `retry only pushes and never commits again`() = runTest {
        val (git, socket) = unpushed("offline")
        git.pushAgain("storefront", GitOpError.Repush.Retry)
        settle()
        assertNull(git.state.value.opError["storefront"])
        assertEquals("Pushing", git.state.value.notice["storefront"]?.text)
        assertEquals(true, git.state.value.notice["storefront"]?.busy)
        settleAlive(socket, 5_000)
        assertEquals("it stays", "Pushing", git.state.value.notice["storefront"]?.text)

        socket.reply("gitPush", """"ok":false,"error":"still offline"""")
        settle()
        assertNull(git.state.value.notice["storefront"])
        assertEquals("Committed, but not pushed", git.state.value.opError["storefront"]?.title)

        git.pushAgain("storefront", GitOpError.Repush.Retry)
        socket.reply("gitPush", """"ok":true""")
        settle()
        assertEquals("Committed and pushed", git.state.value.notice["storefront"]?.text)
        assertEquals(1, git.state.value.commitTick["storefront"])
        assertEquals(1, socket.sentOf("gitCommit").size)
        assertEquals(3, socket.sentOf("gitPush").size)
    }

    @Test
    fun `a push origin is ahead of pulls first`() = runTest {
        val (git, socket) =
            unpushed("origin/main has commits you don't have yet. Pull first, then push.")
        assertEquals("Pull and push", git.state.value.opError["storefront"]?.repush?.label)
        git.pushAgain("storefront", GitOpError.Repush.PullFirst)
        settle()
        assertEquals("Pulling, then pushing", git.state.value.notice["storefront"]?.text)
        assertEquals("nothing pushes before the pull", 1, socket.sentOf("gitPush").size)
        socket.reply("gitPull", """"ok":true""")
        settle()
        assertEquals(2, socket.sentOf("gitPush").size)
        socket.reply("gitPush", """"ok":true""")
        settle()
        assertEquals("Pulled and pushed", git.state.value.notice["storefront"]?.text)

        git.pushAgain("storefront", GitOpError.Repush.PullFirst)
        socket.reply("gitPull", """"ok":false,"error":"diverged"""")
        settle()
        assertEquals("a pull that fails pushes nothing", 2, socket.sentOf("gitPush").size)
        assertNull(git.state.value.notice["storefront"])
        assertEquals(GitOpError("Pull failed", "diverged"), git.state.value.opError["storefront"])
    }

    private fun FakeSocket.snapshot(branch: String) = reply(
        "git",
        """"ok":true,"isRepo":true,"branch":"$branch","defaultBranch":"main","ghCli":true,"files":[]"""
    )

    private fun FakeSocket.checks(fields: String) =
        reply("gitChecks", """"ok":true,"branch":"feat/x",$fields""")

    private val check = """{"name":"test","workflow":"CI","state":"pending","url":""}"""
    private val pr = """"pr":{"number":7,"url":"u","title":"T","checks":[$check]},"commit":null"""

    @Test
    fun `a push offers the checks of its pull request`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("gitChecks"))
        val git = h.session.store<GitStore>()
        socket.snapshot("feat/x")
        socket.checks(pr)
        git.push("storefront")
        socket.reply("gitPush", """"ok":true""")
        settle()
        assertEquals(GitNextStep.Checks, git.state.value.notice["storefront"]?.next)
        git.dismissNotice("storefront")
        assertNull(git.state.value.notice["storefront"])
    }

    @Test
    fun `a push of a branch with no pull request offers one, off the default branch`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("gitChecks"))
        val git = h.session.store<GitStore>()
        fun next(branch: String): GitNextStep? {
            socket.snapshot(branch)
            settle()
            git.push("storefront")
            socket.reply("gitPush", """"ok":true""")
            settle()
            return git.state.value.notice.getValue("storefront").next
        }
        assertNull("nothing is known of the branch yet", next("feat/x"))
        socket.checks(""""pr":null,"commit":null""")
        assertEquals(GitNextStep.CreatePr, next("feat/x"))
        assertNull(next("main"))
    }

    @Test
    fun `a failed commit never pushes`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.commit("storefront", PendingCommit("feat: x", listOf("a.ts"), push = true))
        socket.reply("gitCommit", """"ok":false,"error":"hook failed"""")
        settle()
        val state = git.state.value
        assertEquals(GitOpError("Commit failed", "hook failed"), state.opError["storefront"])
        assertTrue(socket.sentOf("gitPush").isEmpty())
        assertTrue(state.commitPushing.isEmpty())
        assertNull(state.commitTick["storefront"])
    }

    @Test
    fun `a push that times out after the commit still keeps the commit`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.commit("storefront", PendingCommit("feat: x", listOf("a.ts"), push = true))
        socket.reply("gitCommit", """"ok":true""")
        settle()
        settleAlive(socket, 120_000)
        val state = git.state.value
        assertEquals(
            GitOpError(
                "Committed, but not pushed",
                "Push timed out. Check your Mac and try again.",
                GitOpError.Repush.Retry
            ),
            state.opError["storefront"]
        )
        assertEquals(1, state.commitTick["storefront"])
        assertTrue(state.pushing.isEmpty())
    }

    @Test
    fun `nothing starts while a push is out`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val git = h.session.store<GitStore>()
        git.push("storefront")
        git.commit("storefront", PendingCommit("feat: x", listOf("a.ts"), push = true))
        assertTrue(socket.sentOf("gitCommit").isEmpty())
        assertTrue(git.state.value.commitPushing.isEmpty())
    }
}
