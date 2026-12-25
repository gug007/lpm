package cx.lpm.mobile.feature.notes.data

import cx.lpm.mobile.core.data.session.UNDO_CLOSE_MS
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.notes.liveSession
import cx.lpm.mobile.feature.notes.noteJson
import cx.lpm.mobile.feature.notes.notes
import cx.lpm.mobile.feature.notes.pageReply
import cx.lpm.mobile.feature.notes.settle
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The cases of the iOS `NoteUndoTests`. */
class NoteDeletesTest {
    /** A session with chat c1 open and [ids] in it, oldest first. */
    private fun TestScope.chat(vararg ids: String): Pair<TestSession, FakeSocket> {
        val t = liveSession()
        val socket = t.connectReady()
        t.notes.chatDidOpen("p", "c1")
        socket.receive(pageReply("p", "c1", "", ids.reversed().map { noteJson(it) }))
        t.settle(0)
        return t to socket
    }

    private fun TestSession.shown() = notes.state.value.orderedMessages("p", "c1").map { it.id }

    private fun TestSession.remove(id: String) = notes.deletes.remove(
        "p",
        notes.state.value.messages.getValue(notesKey("p", "c1")).first { it.id == id }
    )

    private fun FakeSocket.deleted() = sentOf("notesDeleteMessage").map { it.string("id") }

    private fun FakeSocket.answer(id: String, error: String? = null) = receive(
        """{"t":"notesDeleteMessage","project":"p","id":"$id","ok":${error == null}""" +
            (error?.let { ""","error":"$it"}""" } ?: "}")
    )

    @Test
    fun `a deleted note is back in its place on undo, and the Mac never hears`() = runTest {
        val (t, socket) = chat("a", "b", "c")
        t.remove("b")
        assertEquals(listOf("a", "c"), t.shown())
        t.notes.loadMessages("p", "c1")
        socket.receive(pageReply("p", "c1", "", listOf("d", "c", "b", "a").map { noteJson(it) }))
        t.settle(0)
        assertEquals("the Mac hasn't heard yet", listOf("a", "c", "d"), t.shown())
        t.notes.deletes.undo()
        t.settle(UNDO_CLOSE_MS + 1)
        assertEquals(listOf("a", "b", "c", "d"), t.shown())
        assertTrue(socket.deleted().isEmpty())
    }

    @Test
    fun `deletes in a row share one undo and go together`() = runTest {
        val (t, socket) = chat("a", "b", "c")
        t.remove("a")
        t.settle(UNDO_CLOSE_MS - 100)
        t.remove("b")
        t.remove("b")
        t.settle(UNDO_CLOSE_MS - 100)
        assertEquals(2, t.notes.state.value.deleting.size)
        assertTrue(socket.deleted().isEmpty())
        t.settle(200)
        assertEquals(listOf("a", "b"), socket.deleted())
        assertEquals("out of sight until the Mac answers", listOf("c"), t.shown())
        socket.answer("a")
        socket.answer("b", error = "sql: no rows in result set")
        t.settle(0)
        val s = t.notes.state.value
        assertEquals(listOf("c"), s.messages[notesKey("p", "c1")]?.map { it.id })
        assertTrue(s.deletesSent.isEmpty())
        assertTrue("gone already is gone", s.noteError.isEmpty())
    }

    @Test
    fun `a failed delete brings the note back and says why`() = runTest {
        val (t, socket) = chat("a", "b")
        t.remove("a")
        t.notes.deletes.flush()
        socket.answer("a", error = "disk full")
        t.settle(0)
        val s = t.notes.state.value
        assertEquals(listOf("a", "b"), t.shown())
        assertEquals("disk full", s.noteError[notesKey("p", "a")])
        assertNull(s.chatError["p"])
        assertEquals(1, s.errorTick)
    }

    @Test
    fun `a failure after leaving the chat is said on the list`() = runTest {
        val (t, socket) = chat("a")
        t.remove("a")
        t.notes.chatDidClose("p", "c1")
        t.settle(UNDO_CLOSE_MS + 1)
        socket.answer("a", error = "disk full")
        t.settle(0)
        assertEquals("disk full", t.notes.state.value.chatError["p"])
    }

    @Test
    fun `a delete the Mac never answers comes back`() = runTest {
        val (t, socket) = chat("a")
        t.remove("a")
        t.notes.deletes.flush()
        repeat(3) {
            t.settle(10_000)
            socket.receive("""{"t":"pong"}""")
        }
        assertEquals(listOf("a"), t.shown())
        assertEquals(
            "Deleting the note timed out. Try again.",
            t.notes.state.value.noteError[notesKey("p", "a")]
        )
    }

    @Test
    fun `leaving the app sends it at once`() = runTest {
        val (t, socket) = chat("a")
        t.remove("a")
        t.session.setInForeground(false)
        t.settle(0)
        assertEquals(listOf("a"), socket.deleted())
    }

    @Test
    fun `leaving the Mac sends it at once`() = runTest {
        val (t, socket) = chat("a")
        t.remove("a")
        t.session.resetSessionState()
        assertEquals(listOf("a"), socket.deleted())
        assertEquals(NotesState(), t.notes.state.value)
    }

    @Test
    fun `a dropped connection asks again`() = runTest {
        val (t, socket) = chat("a")
        t.remove("a")
        t.notes.deletes.flush()
        t.notes.onConnectionReset()
        t.settle(0)
        assertEquals(listOf("a", "a"), socket.deleted())
        assertTrue(t.shown().isEmpty())
    }

    @Test
    fun `deleting a chat sends its notes first`() = runTest {
        val (t, socket) = chat("a")
        t.remove("a")
        t.notes.deleteChat("p", "c1")
        assertTrue(t.notes.state.value.deleting.isEmpty())
        assertEquals(listOf("a"), socket.deleted())
        assertEquals(1, socket.sentOf("notesDeleteChat").size)
    }
}
