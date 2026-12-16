package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.conversation.ConversationList
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.finishedAgent
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SessionReadMarkTest {
    private class Fixture(val h: SessionHarness, val socket: FakeSocket) {
        val store: ConversationStore = h.session.store()

        val mark: SessionReadMark?
            get() = SessionReadMark.of(
                agent = h.projects.state.value.project("api")
                    ?.let { finishedAgent(it, TERM, h.clock.millis()) },
                visit = store.seen.visits.value[TERM],
                list = store.state.value.lists[TERM] ?: ConversationList(),
                archives = h.projects.canArchiveAgents
            )

        fun push(id: String, kind: String) = receive(
            """{"t":"conversation","id":"$TERM","project":"api","ok":true,"reset":false,""" +
                """"more":false,"items":[{"id":"$id","kind":"$kind","text":"$id"}]}"""
        )

        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }
    }

    private fun TestScope.opened(keep: Boolean = true): Fixture {
        val h = SessionHarness(this)
        val socket = h.connectReady(
            listOf(LpmClient.AGENT_CONVERSATION_FEATURE, LpmClient.AGENT_ARCHIVE_FEATURE)
        )
        return Fixture(h, socket).apply {
            receive(
                """{"t":"projects","keepFinishedAgents":$keep,"projects":[{"name":"api",""" +
                    """"statusEntries":[{"key":"codex_$TERM","value":"Done","priority":20,""" +
                    """"timestamp":1000,"paneID":"$TERM","endedAt":1000,"seenAt":0}]}]}"""
            )
            store.seen.begin(TERM)
            store.watch(TERM, "api")
            push("a", "prompt")
            push("b", "text")
        }
    }

    @Test
    fun `reading a session leaves it unread until it's marked, and undo brings it back`() =
        runTest {
            val f = opened()
            assertEquals(SessionReadMark.Unread, f.mark)
            assertTrue(f.socket.sentOf("clearStatus").isEmpty())

            f.h.session.markSessionRead(TERM, "api")
            assertEquals(SessionReadMark.Read(undo = true), f.mark)
            assertEquals("Done", f.socket.sentOf("clearStatus").single().string("value"))

            f.h.session.markSessionUnread(TERM, "api")
            assertEquals(SessionReadMark.Unread, f.mark)
        }

    @Test
    fun `read shows until the session goes on`() = runTest {
        val f = opened()
        f.h.session.markSessionRead(TERM, "api")
        f.push("c", "prompt")
        assertNull(f.mark)
    }

    @Test
    fun `where the Mac drops finished agents it reads without undo`() = runTest {
        val f = opened(keep = false)
        f.h.session.markSessionRead(TERM, "api")
        assertEquals(SessionReadMark.Read(undo = false), f.mark)
    }

    private companion object {
        const val TERM = "t1"
    }
}
