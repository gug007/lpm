package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class StopAgentStoreTest {
    private fun item(json: String): ConversationItem =
        ConversationItem.parse(Json.parseToJsonElement(json).jsonObject)!!

    private val prompt = item(PROMPT)
    private val thought = item("""{"id":"t","kind":"tool","what":"think","state":"done"}""")
    private val answer = item("""{"id":"a","kind":"text","text":"Sure"}""")

    @Test
    fun `the newest prompt is unanswered until its answer starts`() {
        val one = UnansweredPrompt("Fix it", "p", 2)
        fun of(vararg items: ConversationItem) =
            UnansweredPrompt.of(ConversationList(items = items.toList()))
        assertEquals(ConversationTool.State.Done, thought.tool?.state)
        assertEquals(one, of(prompt))
        assertEquals(one, of(prompt, thought))
        assertNull(of(prompt, answer))
        assertNull(of())
    }

    @Test
    fun `one sent from here is it before the transcript has it`() {
        fun sent(queued: Boolean, failed: Boolean) = UnansweredPrompt.of(
            ConversationList(
                items = listOf(answer),
                sending = listOf(PendingPrompt("1", "Next", queued, failed))
            )
        )
        assertEquals(UnansweredPrompt("Next"), sent(queued = false, failed = false))
        assertNull("the agent takes it after this turn", sent(queued = true, failed = false))
        assertNull("it never got there", sent(queued = false, failed = true))
    }

    private class Fixture(val h: SessionHarness, val socket: FakeSocket) {
        val store: StopAgentStore = h.session.store()
        val back = mutableListOf<UnansweredPrompt>()
        val stops get() = socket.sentOf("stopAgent")
        val typed get() = socket.sentOf("in").map { it.string("d") }

        fun stop(claudeChat: Boolean = true) {
            store.stop(TERM, "api", claudeChat) { back += it }
            h.scheduler.runCurrent()
        }

        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }

        fun push(items: String) = receive(
            """{"t":"conversation","id":"$TERM","project":"api","ok":true,"reset":true,""" +
                """"items":[$items]}"""
        )
    }

    private fun TestScope.ready(
        features: List<String> = listOf(LpmClient.STOP_AGENT_FEATURE)
    ): Fixture {
        val h = SessionHarness(this)
        return Fixture(h, h.connectReady(features = features)).also { it.push(PROMPT) }
    }

    @Test
    fun `a prompt Claude hands back comes to the composer`() = runTest {
        val f = ready()
        f.stop()
        assertEquals("Fix it", f.stops.single().string("prompt"))
        assertEquals("the Mac presses Esc itself", 0, f.typed.size)
        val reqId = f.stops.single().string("reqId")
        f.receive("""{"t":"stopAgent","reqId":"$reqId","ok":true,"back":true}""")
        assertEquals(listOf(UnansweredPrompt("Fix it", "p", 2)), f.back)
    }

    @Test
    fun `one it kept, or a stop that failed, leaves the composer alone`() = runTest {
        for (reply in listOf(""""ok":true,"back":false""", """"ok":false,"error":"Gone"""")) {
            val f = ready()
            f.stop()
            val reqId = f.stops.single().string("reqId")
            f.receive("""{"t":"stopAgent","reqId":"$reqId",$reply}""")
            assertTrue(f.back.isEmpty())
        }
    }

    @Test
    fun `Esc alone stops it from the terminal, once answered, and on an older Mac`() = runTest {
        ready().let {
            it.stop(claudeChat = false)
            assertEquals(1, it.typed.size)
            assertEquals(0, it.stops.size)
        }
        ready().let {
            it.push("""$PROMPT,{"id":"a","kind":"text","text":"Sure"}""")
            it.stop()
            assertEquals(1, it.typed.size)
            assertEquals(0, it.stops.size)
        }
        ready(features = emptyList()).let {
            it.stop()
            assertEquals(1, it.typed.size)
            assertEquals(0, it.stops.size)
        }
    }

    @Test
    fun `a second tap waits, so two don't open Claude's rewind list`() = runTest {
        val f = ready()
        f.stop(claudeChat = false)
        f.stop(claudeChat = false)
        assertEquals(1, f.typed.size)
        f.store.stopped(TERM)
        f.stop(claudeChat = false)
        assertEquals("a new message starts a turn to stop", 2, f.typed.size)
        f.h.scheduler.advanceTimeBy(3_000)
        f.stop(claudeChat = false)
        assertEquals(3, f.typed.size)
    }

    @Test
    fun `OpenCode gets the second Esc it asks for, a moment apart`() = runTest {
        val f = ready()
        f.receive(
            """{"t":"terminals","project":"api","terminals":""" +
                """[{"id":"$TERM","label":"A","project":"api","cli":"opencode"}]}"""
        )
        f.stop(claudeChat = false)
        assertEquals(1, f.typed.size)
        f.h.scheduler.advanceTimeBy(500)
        assertEquals(2, f.typed.size)
    }

    private companion object {
        const val TERM = "t-1"
        const val PROMPT = """{"id":"p","kind":"prompt","text":"Fix it","images":2}"""
    }
}
