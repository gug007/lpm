package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.projectAgentRows
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AgentProblemStoreTest {
    private class Fixture(val h: SessionHarness, val socket: FakeSocket, val scope: TestScope) {
        val store: AgentProblemStore = h.session.store()

        val row: ProjectAgentRow
            get() = projectAgentRows(
                h.session.store<ProjectsStore>().state.value.project("api")!!,
                now = 1_000,
                tabTitles = emptyMap()
            ).single()

        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }

        fun read(since: Long = SINCE) {
            scope.backgroundScope.launch { store.read("api", TERM, since) }
            h.scheduler.runCurrent()
        }

        fun said(items: String) = receive(
            """{"t":"conversation","id":"$TERM","project":"api","ok":true,"reset":true,""" +
                """"items":[$items]}"""
        )

        fun tryAgain(): String {
            store.tryAgain(row, "api", TERM)
            h.scheduler.runCurrent()
            return socket.sentOf("answerAgent").last().string("reqId")!!
        }
    }

    private fun TestScope.ready(
        features: List<String> = listOf("answerAgent", "agentConversation")
    ): Fixture {
        val h = SessionHarness(this)
        return Fixture(h, h.connectReady(features), this).also {
            it.receive(
                """{"t":"projects","projects":[{"name":"api","statusEntries":[""" +
                    """{"key":"claude_code_a","value":"Error","timestamp":$SINCE,""" +
                    """"paneID":"$TERM"}]}]}"""
            )
            it.receive(
                """{"t":"terminals","project":"api","terminals":""" +
                    """[{"id":"$TERM","label":"A","project":"api","cli":"claude"}]}"""
            )
        }
    }

    @Test
    fun `a stopped agent's chat is followed just long enough to say why`() = runTest {
        val f = ready()
        f.read()
        assertEquals(1, f.socket.sentOf("conversationWatch").size)
        f.said("""{"id":"p","kind":"prompt","text":"Go"}""")
        assertNull(f.store.state.value.text(TERM, SINCE))
        f.said(FAILED)
        assertEquals("API Error: 529", f.store.state.value.text(TERM, SINCE))
        assertNull("another problem's words", f.store.state.value.text(TERM, SINCE + 1))
        f.h.scheduler.advanceTimeBy(6_100)
        assertEquals(1, f.socket.sentOf("conversationUnwatch").size)

        f.read()
        assertEquals("once is enough", 1, f.socket.sentOf("conversationWatch").size)
        f.read(since = SINCE + 1)
        assertEquals("a new problem is read", 2, f.socket.sentOf("conversationWatch").size)
    }

    @Test
    fun `Try Again tells the agent to continue and waits for it to go on`() = runTest {
        val f = ready()
        val reqId = f.tryAgain()
        val sent = f.socket.sentOf("answerAgent").single()
        assertEquals("continue", sent.string("text"))
        assertEquals("reply", sent.string("action"))
        assertEquals("claude_code_a", sent.string("key"))
        assertEquals(setOf(TERM), f.store.state.value.trying)
        f.store.tryAgain(f.row, "api", TERM)
        f.h.scheduler.runCurrent()
        assertEquals("one at a time", 1, f.socket.sentOf("answerAgent").size)

        f.receive("""{"t":"answerAgent","reqId":"$reqId","ok":true}""")
        assertEquals(setOf(TERM), f.store.state.value.trying)
        f.h.scheduler.advanceTimeBy(4_100)
        assertTrue(f.store.state.value.trying.isEmpty())
        assertTrue(f.store.state.value.errors.isEmpty())
    }

    @Test
    fun `a try the Mac turned down says why and can be pressed again`() = runTest {
        val f = ready()
        val reqId = f.tryAgain()
        f.receive("""{"t":"answerAgent","reqId":"$reqId","ok":false,"error":"It moved on"}""")
        assertEquals(mapOf(TERM to "It moved on"), f.store.state.value.errors)
        assertTrue(f.store.state.value.trying.isEmpty())
        f.tryAgain()
        assertTrue(f.store.state.value.errors.isEmpty())
    }

    @Test
    fun `a Mac that takes no replies or reads no chats is asked for neither`() = runTest {
        val f = ready(features = emptyList())
        f.read()
        f.store.tryAgain(f.row, "api", TERM)
        f.h.scheduler.runCurrent()
        assertEquals(0, f.socket.sentOf("conversationWatch").size)
        assertEquals(0, f.socket.sentOf("answerAgent").size)
    }

    private companion object {
        const val TERM = "t-1"
        const val SINCE = 500L
        const val FAILED = """{"id":"p","kind":"prompt","text":"Go"},""" +
            """{"id":"e","kind":"notice","notice":"error","text":"API Error: 529"}"""
    }
}
