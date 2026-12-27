package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.data.testing.settleAlive
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class TakeBackStoreTest {
    private class Fixture(val h: SessionHarness, val socket: FakeSocket) {
        val store: TakeBackStore = h.session.store()
        val conversations: ConversationStore = h.session.store()
        val back = mutableListOf<String>()
        val asked get() = socket.sentOf("takeBack")
        val sending
            get() = conversations.state.value.lists[TERM]?.sending.orEmpty()
        val stayed get() = store.state.value.stayed[TERM]

        fun take(text: String) {
            store.takeBack(TERM, "api", sending.first { it.text == text }.id) { back += it }
            h.scheduler.runCurrent()
        }

        fun answer(reply: String) {
            socket.receive(
                """{"t":"takeBack","reqId":"${asked.last().string("reqId")}",$reply}"""
            )
            h.scheduler.runCurrent()
        }

        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }
    }

    /** Claude at work, with "One" and "Two" waiting for its next step. */
    private fun TestScope.ready(
        features: List<String> = listOf(LpmClient.TAKE_BACK_FEATURE)
    ): Fixture {
        val h = SessionHarness(this)
        val socket =
            h.connectReady(features = features + LpmClient.AGENT_CONVERSATION_FEATURE)
        val f = Fixture(h, socket)
        f.receive(
            """{"t":"projects","projects":[{"name":"api","label":"api","statusEntries":[""" +
                """{"key":"c","value":"Running","paneID":"$TERM","timestamp":1}]}]}"""
        )
        f.conversations.watch(TERM, "api")
        f.receive(
            """{"t":"conversation","id":"$TERM","project":"api","ok":true,"reset":true,""" +
                """"items":[{"id":"p","kind":"prompt","text":"Fix it"}]}"""
        )
        f.conversations.noteSent(TERM, "One")
        f.conversations.noteSent(TERM, "Two")
        h.scheduler.runCurrent()
        return f
    }

    @Test
    fun `a message taken back leaves the queue for the message box`() = runTest {
        val f = ready()
        assertEquals(listOf(true, true), f.sending.map { it.waits && it.delivered })
        f.take("Two")
        val asked = f.asked.single()
        assertEquals(TERM, asked.string("terminalId"))
        assertEquals("api", asked.string("project"))
        assertEquals(listOf("One", "Two"), asked.strings("queued"))
        assertEquals(1, asked.int("at"))
        assertEquals(setOf(TERM), f.store.state.value.taking)
        f.take("One")
        assertEquals("one at a time in a tab", 1, f.asked.size)

        f.answer(""""ok":true,"taken":"taken"""")
        assertEquals(listOf("Two"), f.back)
        assertEquals(listOf("One"), f.sending.map { it.text })
        assertTrue(f.store.state.value.taking.isEmpty())
        assertEquals(null, f.stayed)
    }

    @Test
    fun `one that has to stay says why, and stays`() = runTest {
        val whys = mapOf(
            """"ok":true,"taken":"read"""" to StayedQueued(
                "Claude has already read that message",
                "Send another one to add to it."
            ),
            """"ok":true,"taken":"mixed"""" to StayedQueued(
                "Couldn't take the message back",
                "It waits together with messages sent from somewhere else. " +
                    "Press ↑ in the terminal to change them."
            ),
            """"ok":true,"taken":"covered"""" to StayedQueued(
                "Couldn't take the message back",
                "Something else is open in Claude's terminal. Your message is still waiting."
            ),
            """"ok":false,"error":"Gone."""" to
                StayedQueued("Couldn't take the message back", "Gone.")
        )
        val f = ready()
        for ((reply, why) in whys) {
            f.take("One")
            f.answer(reply)
            assertEquals(why, f.stayed)
            assertEquals(listOf("One", "Two"), f.sending.map { it.text })
        }
        assertTrue(f.back.isEmpty())
        f.store.dismiss(TERM)
        assertEquals(null, f.stayed)
    }

    @Test
    fun `no answer gives up after twenty seconds`() = runTest {
        val f = ready()
        f.take("One")
        settleAlive(f.socket, 21_000)
        assertEquals("The Mac didn't answer in time.", f.stayed?.detail)
        assertTrue(f.store.state.value.taking.isEmpty())
    }

    @Test
    fun `an older Mac isn't asked`() = runTest {
        val f = ready(features = emptyList())
        assertFalse(f.store.available)
        f.take("One")
        assertTrue(f.asked.isEmpty())
    }

    @Test
    fun `a message is delivered once it's all typed in`() = runTest {
        val f = ready()
        var submitting = true
        f.h.terminals.openTerminalScreen(TERM, this, hooks { submitting })
        f.conversations.noteSent(TERM, "Three")
        settleAlive(f.socket, 1_000)
        assertFalse(f.sending.last().delivered)
        submitting = false
        settleAlive(f.socket, 1_000)
        assertTrue(f.sending.last().delivered)
    }

    private fun hooks(submitting: () -> Boolean) = TerminalHooks(
        seed = { _, _, _, _ -> },
        output = {},
        submit = {},
        capture = { _, done -> done("") },
        submitting = submitting
    )

    private companion object {
        const val TERM = "p-1"
    }
}
