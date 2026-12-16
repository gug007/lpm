package cx.lpm.mobile.core.data.tellwhen

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.TellWhenNews
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.TerminalRun
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class TellWhenStoreTest {
    private class Fixture(val h: SessionHarness, val socket: FakeSocket) {
        val store: TellWhenStore = h.session.store()
        val state: TellWhenState get() = store.state.value
        val alerts get() = h.session.alerts.alerts.value

        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }
    }

    private fun TestScope.ready(offered: Boolean = true): Fixture {
        val h = SessionHarness(this)
        val features = if (offered) listOf(LpmClient.TELL_WHEN_FEATURE) else emptyList()
        return Fixture(h, h.connectReady(features))
    }

    private fun tab(cli: String = "") = checkNotNull(
        TerminalInfo.parse(
            Json.parseToJsonElement(
                """{"id":"web-1","label":"Terminal 1","project":"web","cli":"$cli"}"""
            ) as JsonObject
        )
    )

    private val running =
        """{"t":"terminalRun","id":"web-1","run":{"run":"7-1","name":"npm test","startedAt":5}}"""
    private val run = TerminalRun("7-1", "npm test", 5)

    @Test
    fun `a plain terminal's command is offered, never an agent's`() = runTest {
        val f = ready()
        assertEquals(1, f.socket.sentOf("tellWhenList").size)
        f.receive(running)
        assertEquals(run, f.state.run(tab()))
        assertNull(f.state.run(tab(cli = "claude")))
        f.receive("""{"t":"terminalRun","id":"web-1","run":null}""")
        assertNull(f.state.run(tab()))
    }

    @Test
    fun `an older Mac offers nothing`() = runTest {
        val f = ready(offered = false)
        f.receive(running)
        assertNull(f.state.run(tab()))
        assertTrue(f.socket.sentOf("tellWhenList").isEmpty())
    }

    @Test
    fun `asking ticks it at once and turning it off says so`() = runTest {
        val f = ready()
        f.store.tell(run, tab())
        assertTrue(f.state.isArmed("web-1"))
        assertEquals("7-1", f.socket.sentOf("tellWhen").single().string("run"))
        f.store.cancel("web-1")
        assertFalse(f.state.isArmed("web-1"))
        assertEquals("web-1", f.socket.sentOf("tellWhenCancel").single().string("terminal"))

        f.store.tellAction("web", "r", "Deploy")
        assertTrue(f.state.isArmed("r"))
        assertEquals("Deploy", f.socket.sentOf("tellWhen").last().string("label"))
        f.store.cancelAction("r")
        assertEquals("r", f.socket.sentOf("tellWhenCancel").last().string("runId"))
    }

    @Test
    fun `the Mac keeps its list while the phone is away`() = runTest {
        val f = ready()
        f.receive(running)
        f.receive(
            """{"t":"tellWhens","waits":[{"project":"web","name":"npm test","terminal":"web-1"}]}"""
        )
        f.socket.fail()
        f.h.scheduler.runCurrent()
        assertTrue(f.state.isArmed("web-1"))
        assertTrue(f.state.runs.isEmpty())
    }

    @Test
    fun `one that was over says how it went, and a refusal why`() = runTest {
        val f = ready()
        f.store.tell(run, tab())
        f.receive(
            """{"t":"tellWhen","ok":true,"terminal":"web-1","over":true,"body":"It finished."}"""
        )
        assertFalse(f.state.isArmed("web-1"))
        assertEquals("It finished.", f.alerts.notice)

        f.store.tellAction("web", "r", "Deploy")
        f.receive("""{"t":"tellWhen","ok":true,"runId":"r"}""")
        assertTrue(f.state.isArmed("r"))
        f.receive("""{"t":"tellWhen","ok":false,"runId":"r","error":"It is over."}""")
        assertFalse(f.state.isArmed("r"))
        assertEquals("It is over.", f.alerts.actionError)
    }

    @Test
    fun `the news comes once and takes the tick off`() = runTest {
        val f = ready()
        val news = mutableListOf<TellWhenNews>()
        backgroundScope.launch { f.store.news.collect(news::add) }
        f.h.scheduler.runCurrent()
        f.store.tell(run, tab())
        f.receive(
            """{"t":"tellWhenDone","project":"web","terminal":"web-1","title":"Web",""" +
                """"body":"npm test succeeded after 5s.","ts":1,"tab":true}"""
        )
        assertFalse(f.state.isArmed("web-1"))
        assertEquals(
            TellWhenNews("web-1", "web", "Web", "npm test succeeded after 5s.", "web-1"),
            news.single()
        )
    }
}
