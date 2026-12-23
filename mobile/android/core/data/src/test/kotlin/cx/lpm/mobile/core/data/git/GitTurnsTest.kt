package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class GitTurnsTest {
    private val key = GitExtrasStore.turnKey("shop")

    private fun turn(head: String, vararg files: String) =
        """{"t":"gitTurnFiles","project":"shop","ok":true,"turn":{"base":"one","head":"$head",""" +
            """"at":1000,"agent":"claude","running":true,"files":[""" +
            files.joinToString { """{"path":"$it","status":"modified","staged":false}""" } + "]}}"

    private fun diff(head: String, text: String) =
        """{"t":"gitTurnDiffs","project":"shop","ok":true,"base":"one","head":"$head",""" +
            """"files":[{"path":"a.ts","diff":"$text","binary":false,"truncated":false}]}"""

    private fun TestScope.connected() = SessionHarness(this).let { h ->
        val socket = h.connectReady(listOf(LpmClient.GIT_LAST_TURN_FEATURE))
        Triple(h.session.store<GitExtrasStore>(), h.session.store<GitStore>(), socket)
    }

    @Test
    fun `diffs of copies the turn moved past are read again`() = runTest {
        val (extras, git, socket) = connected()
        assertTrue(extras.canTurnScope)
        extras.loadTurn("shop")
        socket.receive(turn("two", "a.ts"))
        testScheduler.runCurrent()
        assertEquals("two", extras.state.value.turns["shop"]?.head)

        git.loadDiff(key, "a.ts")
        testScheduler.advanceTimeBy(100)
        assertEquals("two", socket.sentOf("gitTurnDiffs").single().string("head"))
        socket.receive(diff("two", "+first"))
        testScheduler.runCurrent()
        assertEquals("+first", git.state.value.diffs[GitDiffKey(key, "a.ts")]?.diff)

        extras.loadTurn("shop")
        socket.receive(turn("three", "a.ts"))
        testScheduler.advanceTimeBy(100)
        socket.receive(diff("two", "+late"))
        testScheduler.advanceTimeBy(100)
        assertEquals("+first", git.state.value.diffs[GitDiffKey(key, "a.ts")]?.diff)
        assertEquals("three", socket.sentOf("gitTurnDiffs").last().string("head"))
        socket.receive(diff("three", "+second"))
        testScheduler.runCurrent()
        assertEquals("+second", git.state.value.diffs[GitDiffKey(key, "a.ts")]?.diff)

        extras.loadTurn("shop")
        socket.receive(turn("four", "b.ts"))
        testScheduler.runCurrent()
        assertNull(git.state.value.diffs[GitDiffKey(key, "a.ts")])
    }

    @Test
    fun `a change heard while the turn is read asks once more`() = runTest {
        val (extras, _, socket) = connected()
        repeat(3) { extras.loadTurn("shop") }
        assertEquals(1, socket.sentOf("gitTurnFiles").size)
        socket.receive(turn("two", "a.ts"))
        testScheduler.runCurrent()
        assertEquals(2, socket.sentOf("gitTurnFiles").size)
    }

    @Test
    fun `no turn to show is no error`() = runTest {
        val (extras, _, socket) = connected()
        extras.loadTurn("shop")
        socket.receive("""{"t":"gitTurnFiles","project":"shop","ok":true,"turn":null}""")
        testScheduler.runCurrent()
        assertTrue("shop" in extras.state.value.turnLoaded)
        assertNull(extras.state.value.turns["shop"])
        assertNull(extras.state.value.turnErrors["shop"])
    }
}
