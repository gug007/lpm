package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Entries from before the list a watch sent, which the Mac keeps current once told of them. */
@OptIn(ExperimentalCoroutinesApi::class)
class ConversationKeptStoreTest {
    private class Fixture(val h: SessionHarness, val socket: FakeSocket) {
        val store: ConversationStore = h.session.store()
        val marks get() = store.state.value.lists[TERM]?.items.orEmpty().map { it.mark }
        val told
            get() = socket.sentOf("conversationKept").map {
                listOf("id", "from", "before").map(it::string) to it.strings("marks")
            }

        fun push(items: String, reset: Boolean = false) = receive(
            """{"t":"conversation","id":"$TERM","project":"api","ok":true,"reset":$reset,""" +
                """"more":true,"items":[$items]}"""
        )

        fun page(items: String) {
            val asked = socket.sentOf("conversationPage").last().string("reqId")
            receive(
                """{"t":"conversationPage","ok":true,"items":[$items],"more":true,""" +
                    """"reqId":"$asked"}"""
            )
        }

        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }
    }

    private fun TestScope.watching(): Fixture {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf(LpmClient.AGENT_CONVERSATION_FEATURE))
        return Fixture(h, socket).also {
            it.receive("""{"t":"projects","projects":[{"name":"api","label":"api"}]}""")
            it.store.watch(TERM, "api")
        }
    }

    private fun said(id: String, mark: String? = "v$id") =
        """{"id":"$id","kind":"text","text":"$id"${mark?.let { ""","v":"$it"""" }.orEmpty()}}"""

    @Test
    fun `the Mac is told once of what was scrolled back to`() = runTest {
        val f = watching()
        f.push("${said("d")},${said("e")}", reset = true)
        f.store.loadEarlier(TERM, "api")
        f.h.scheduler.runCurrent()
        f.page(said("c"))
        assertEquals(listOf(listOf(TERM, "c", "d") to listOf("vc")), f.told)

        val there = async { f.store.loadBack(TERM, "api", "a") }
        f.h.scheduler.runCurrent()
        f.page("${said("a")},${said("b")}")
        assertTrue(there.await())
        assertEquals(listOf(TERM, "a", "c") to listOf("va", "vb"), f.told.last())

        f.push(said("a", "va2"))
        assertEquals(listOf("va2", "vb", "vc", "vd", "ve"), f.marks)
        assertEquals(2, f.told.size)
    }

    @Test
    fun `a list sent again tells the Mac of what stayed from before it`() = runTest {
        val f = watching()
        f.push("${said("a")},${said("b")}", reset = true)
        assertEquals(0, f.told.size)
        f.push("${said("b")},${said("c")}", reset = true)
        assertEquals(listOf(listOf(TERM, "a", "b") to listOf("va")), f.told)
    }

    @Test
    fun `a Mac that marks no entries is told nothing`() = runTest {
        val f = watching()
        f.push("${said("a", null)},${said("b", null)}", reset = true)
        f.push(said("b", null), reset = true)
        assertEquals(2, f.marks.size)
        assertEquals(0, f.told.size)
    }

    private companion object {
        const val TERM = "t-1"
    }
}
