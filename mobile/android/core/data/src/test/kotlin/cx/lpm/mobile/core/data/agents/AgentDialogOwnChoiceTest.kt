package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A pick-many question's own choice, written and not added yet, goes in before Submit. */
@OptIn(ExperimentalCoroutinesApi::class)
class AgentDialogOwnChoiceTest {
    private class Phone(private val test: TestScope, val socket: FakeSocket, h: SessionHarness) {
        val store: AgentDialogStore = h.session.store()

        val read: AgentDialogRead get() = store.state.value.reads.getValue("t-1")

        fun settle() = test.testScheduler.runCurrent()

        fun pages(id: String, login: Boolean = false, own: String = "") {
            socket.receive(
                """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"k","ts":42,""" +
                    """"dialog":{"id":"$id","question":"Which pages?","details":[],"options":[""" +
                    """{"key":"1","label":"Login","description":"","typed":false,""" +
                    """"checked":$login},{"key":"2","label":"Something else","description":"",""" +
                    """"typed":true,"checked":${own.isNotEmpty()},"input":true,"text":"$own"}],""" +
                    """"submit":{"key":"\t","label":"Submit","description":"","typed":false}}}"""
            )
            settle()
        }

        fun submitWith(text: String, done: (WriteOutcome) -> Unit = {}) {
            val dialog = read.dialog!!
            store.pick(dialog.submit!!, read, AskWords(dialog.options.last(), text, done))
            settle()
        }

        fun sent() = socket.sentOf("answerAgent")
            .map { listOfNotNull(it.string("option"), it.string("text")) }

        fun macSays(error: String? = null) {
            val reqId = socket.sentOf("answerAgent").last().string("reqId")
            val word = if (error == null) "\"ok\":true" else "\"ok\":false,\"error\":\"$error\""
            socket.receive("""{"t":"answerAgent",$word,"reqId":"$reqId"}""")
            settle()
        }
    }

    private fun TestScope.phone(): Phone {
        val h = SessionHarness(this)
        val features = listOf("agentDialog", "agentDialogForm", "agentDialogInput")
        return Phone(this, h.connectReady(features = features), h)
    }

    @Test
    fun `it goes in first and Submit once the screen shows it`() = runTest {
        val phone = phone()
        phone.pages("d-1", login = true)
        var said: WriteOutcome? = null
        phone.submitWith("Blog") { said = it }
        assertEquals(listOf(listOf("2", "Blog")), phone.sent())
        phone.macSays()
        assertEquals(WriteOutcome.Taken, said)
        assertEquals("not before it shows", 1, phone.sent().size)
        phone.pages("d-2", login = true, own = "Blog")
        assertEquals(listOf(listOf("2", "Blog"), listOf("\t")), phone.sent())
    }

    @Test
    fun `new words for one already added go in too, which leaves the question's id`() = runTest {
        val phone = phone()
        phone.pages("d-1", own = "Blog")
        phone.submitWith("Shop")
        phone.macSays()
        phone.pages("d-1", own = "Blog")
        assertEquals("the old words still show", 1, phone.sent().size)
        phone.pages("d-1", own = "Shop")
        assertEquals(listOf(listOf("2", "Shop"), listOf("\t")), phone.sent())
    }

    @Test
    fun `words its box already holds have nothing to add`() = runTest {
        val phone = phone()
        phone.pages("d-1", own = "Blog")
        phone.submitWith("Blog")
        assertEquals(listOf(listOf("\t")), phone.sent())
    }

    @Test
    fun `one emptied is taken back before Submit`() = runTest {
        val phone = phone()
        phone.pages("d-1", login = true, own = "Blog")
        phone.submitWith("")
        assertEquals(listOf(listOf("2", "")), phone.sent())
        phone.macSays()
        phone.pages("d-2", login = true)
        assertEquals(listOf("\t"), phone.sent().last())
    }

    @Test
    fun `it follows a box still on its way`() = runTest {
        val phone = phone()
        phone.pages("d-1")
        phone.store.pick(phone.read.dialog!!.options.first(), phone.read)
        phone.submitWith("Blog")
        assertEquals(listOf(listOf("1")), phone.sent())
        phone.macSays()
        phone.pages("d-2", login = true)
        assertEquals(listOf("2", "Blog"), phone.sent().last())
        phone.macSays()
        phone.pages("d-3", login = true, own = "Blog")
        assertEquals(listOf(listOf("1"), listOf("2", "Blog"), listOf("\t")), phone.sent())
    }

    @Test
    fun `words the Mac turned down keep Submit from going`() = runTest {
        val phone = phone()
        phone.pages("d-1")
        var said: WriteOutcome? = null
        phone.submitWith("Blog") { said = it }
        phone.macSays(error = "The question changed.")
        assertEquals(WriteOutcome.Refused("The question changed."), said)
        assertEquals("The question changed.", phone.store.state.value.errors["t-1"])
        assertNull(phone.store.state.value.ticks["t-1"])
        phone.pages("d-1")
        assertTrue(phone.sent().size == 1)
    }
}
