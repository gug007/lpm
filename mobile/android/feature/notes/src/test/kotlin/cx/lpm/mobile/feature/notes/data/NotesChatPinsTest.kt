package cx.lpm.mobile.feature.notes.data

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.notes.liveSession
import cx.lpm.mobile.feature.notes.noteJson
import cx.lpm.mobile.feature.notes.notes
import cx.lpm.mobile.feature.notes.settle
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Pinned chats against a Mac the test answers for itself. */
class NotesChatPinsTest {
    private fun chat(id: String, updatedAt: Long, pinned: Boolean = false) =
        """{"id":"$id","title":"$id","createdAt":1,"updatedAt":$updatedAt,"pinned":$pinned}"""

    private fun TestSession.ids() = notes.state.value.chatList("p").map { it.id }

    /** A Mac that pins chats, with [chats] loaded for project `p`. */
    private fun TestScope.notebook(vararg chats: String): Pair<TestSession, FakeSocket> {
        val t = liveSession()
        val socket = t.connectReady(features = listOf(LpmClient.NOTES_PIN_FEATURE))
        t.notes.loadChats("p")
        socket.receive(
            """{"t":"notesChats","project":"p","ok":true,"chats":[${chats.joinToString(",")}]}"""
        )
        t.settle(0)
        return t to socket
    }

    @Test
    fun `pinning is offered only by a Mac that pins chats`() = runTest {
        val t = liveSession()
        t.connectReady()
        assertFalse(t.notes.canPinChats)
    }

    @Test
    fun `a pinned chat leads the list once the Mac says so`() = runTest {
        val (t, socket) = notebook(chat("new", 30), chat("mid", 20), chat("old", 10))
        assertTrue(t.notes.canPinChats)

        t.notes.setChatPinned("p", "old", true)
        t.notes.setChatPinned("p", "old", true)
        val sent = socket.sentOf("notesPinChat").single()
        assertEquals("old", sent.string("chatId"))
        assertEquals(true, sent.bool("pinned"))
        assertEquals(listOf("new", "mid", "old"), t.ids())
        assertTrue(notesKey("p", "old") in t.notes.state.value.chatMutating)

        socket.receive(
            """{"t":"notesPinChat","project":"p","chatId":"old","pinned":true,"ok":true}"""
        )
        t.settle(0)
        val s = t.notes.state.value
        assertEquals(listOf("old", "new", "mid"), t.ids())
        assertTrue(s.chatList("p").first().pinned)
        assertEquals(10L, s.chatList("p").first().updatedAt)
        assertTrue(s.chatMutating.isEmpty())
    }

    @Test
    fun `an unpinned chat goes back among the others by its last note`() = runTest {
        val (t, socket) = notebook(chat("pin", 20, pinned = true), chat("new", 30), chat("old", 10))
        t.notes.setChatPinned("p", "pin", false)
        assertEquals(false, socket.sentOf("notesPinChat").single().bool("pinned"))
        socket.receive(
            """{"t":"notesPinChat","project":"p","chatId":"pin","pinned":false,"ok":true}"""
        )
        t.settle(0)
        assertEquals(listOf("new", "pin", "old"), t.ids())
    }

    @Test
    fun `a note or a new chat never passes a pinned chat`() = runTest {
        val (t, socket) = notebook(chat("pin", 5, pinned = true), chat("new", 30), chat("old", 10))
        t.notes.addNote("p", "old", "hello")
        val note = noteJson("n1", chatId = "old", ts = 40)
        socket.receive(
            """{"t":"notesAddMessage","project":"p","chatId":"old","ok":true,"message":$note}"""
        )
        t.settle(0)
        assertEquals(listOf("pin", "old", "new"), t.ids())
        assertEquals(40L, t.notes.state.value.chatList("p")[1].updatedAt)

        t.notes.createChat("p", "fresh")
        socket.receive(
            """{"t":"notesCreateChat","project":"p","ok":true,"chat":${chat("fresh", 50)}}"""
        )
        t.settle(0)
        assertEquals(listOf("pin", "fresh", "old", "new"), t.ids())
    }

    @Test
    fun `a refused pin leaves the list and says why`() = runTest {
        val (t, socket) = notebook(chat("new", 30), chat("old", 10))
        t.notes.setChatPinned("p", "old", true)
        socket.receive(
            """{"t":"notesPinChat","project":"p","chatId":"old","ok":false,"error":"Locked"}"""
        )
        t.settle(0)
        val s = t.notes.state.value
        assertEquals(listOf("new", "old"), t.ids())
        assertFalse(s.chatList("p").last().pinned)
        assertEquals("Locked", s.chatError["p"])
        assertTrue(s.chatMutating.isEmpty())
    }

    @Test
    fun `a pin the Mac never answers times out`() = runTest {
        val (t, socket) = notebook(chat("new", 30), chat("old", 10))
        t.notes.setChatPinned("p", "old", true)
        // Keep the link answering its pings, so only the pin goes unanswered.
        repeat(3) {
            t.settle(10_000)
            socket.receive("""{"t":"pong"}""")
        }
        t.settle(0)
        val s = t.notes.state.value
        assertEquals("Pinning the chat timed out. Try again.", s.chatError["p"])
        assertTrue(s.chatMutating.isEmpty())
    }
}
