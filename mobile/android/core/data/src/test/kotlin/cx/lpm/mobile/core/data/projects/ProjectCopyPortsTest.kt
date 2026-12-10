package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ProjectCopyPortsTest {
    private fun TestScope.settle() = testScheduler.runCurrent()

    private fun FakeSocket.family() = receive(
        """{"t":"projects","projects":[{"name":"web"},{"name":"web-2","parentName":"web"},
           {"name":"api"}]}"""
    )

    @Test
    fun `the original and its copies wear the choice at once, and the Mac hears it`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.COPY_PORTS_FEATURE))
        socket.family()
        settle()
        val store = h.projects
        assertTrue(store.canSetCopyPorts)

        store.setCopyPorts(store.state.value.project("web-2")!!, true)
        val state = store.state.value
        assertEquals(100, state.project("web")!!.copyPorts)
        assertEquals(100, state.project("web-2")!!.copyPorts)
        assertNull(state.project("api")!!.copyPorts)
        val sent = socket.sentOf("setCopyPorts").single()
        assertEquals("web-2", sent.string("project"))
        assertEquals(100, sent.int("step"))

        store.setCopyPorts(store.state.value.project("web")!!, false)
        assertNull(store.state.value.project("web-2")!!.copyPorts)
        assertNull(socket.sentOf("setCopyPorts").last().int("step"))
    }

    @Test
    fun `a refusal is shown and the list asked for again`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.COPY_PORTS_FEATURE))
        socket.family()
        settle()
        val asked = socket.sentOf("projects").size
        h.projects.setCopyPorts(h.projects.state.value.project("web")!!, true)
        socket.receive(
            """{"t":"setCopyPorts","project":"web","ok":false,"error":"No such project"}"""
        )
        settle()
        assertEquals(asked + 1, socket.sentOf("projects").size)
    }

    @Test
    fun `a Mac without it is left alone`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        socket.family()
        settle()
        assertFalse(h.projects.canSetCopyPorts)
        h.projects.setCopyPorts(h.projects.state.value.project("web")!!, true)
        assertTrue(socket.sentOf("setCopyPorts").isEmpty())
        assertNull(h.projects.state.value.project("web")!!.copyPorts)
    }
}
