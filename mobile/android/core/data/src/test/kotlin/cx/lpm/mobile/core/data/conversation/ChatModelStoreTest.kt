package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ChatModelStoreTest {
    private fun reply(verb: String, reqId: String, model: String) =
        """{"t":"$verb","ok":true,"reqId":"$reqId","model":{"cli":"claude","model":"$model"}}"""

    @Test
    fun `says what the chat runs on and switches it`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf(LpmClient.CHAT_MODEL_FEATURE))
        val store: ChatModelStore = h.session.store()
        fun lastId(verb: String) = socket.sentOf(verb).last().string("reqId").orEmpty()
        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }

        launch { store.look(TERM, "api") }
        h.scheduler.runCurrent()
        receive(reply("chatModel", lastId("chatModel"), "fable"))
        assertEquals("fable", store.state.value.known[TERM]?.model)

        val pick = async { store.pick(TERM, "api", model = "opus") }
        h.scheduler.runCurrent()
        assertEquals("opus", socket.sentOf("setChatModel").single().string("model"))
        assertTrue(TERM in store.state.value.switching)
        assertNull(store.pick(TERM, "api", model = "haiku"))
        assertEquals(1, socket.sentOf("setChatModel").size)
        receive(reply("setChatModel", lastId("setChatModel"), "opus"))
        assertNull(pick.await())
        assertEquals("opus", store.state.value.known[TERM]?.model)
        assertTrue(store.state.value.switching.isEmpty())

        val refused = async { store.pick(TERM, "api", effort = "max") }
        h.scheduler.runCurrent()
        receive(
            """{"t":"setChatModel","ok":false,"error":"Answer it first.",""" +
                """"reqId":"${lastId("setChatModel")}"}"""
        )
        assertEquals("Answer it first.", refused.await())
        assertEquals("opus", store.state.value.known[TERM]?.model)

        launch { store.look(TERM, "api") }
        h.scheduler.runCurrent()
        receive("""{"t":"chatModel","ok":false,"error":"","reqId":"${lastId("chatModel")}"}""")
        assertEquals("opus", store.state.value.known[TERM]?.model)

        launch { store.look(TERM, "api") }
        h.scheduler.runCurrent()
        receive(
            """{"t":"chatModel","ok":false,"error":"Gone.","reqId":"${lastId("chatModel")}"}"""
        )
        assertNull(store.state.value.known[TERM])
    }

    @Test
    fun `an older lpm is never asked`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        h.session.store<ChatModelStore>().look(TERM, "api")
        assertTrue(socket.sentOf("chatModel").isEmpty())
    }

    private companion object {
        const val TERM = "t-1"
    }
}
