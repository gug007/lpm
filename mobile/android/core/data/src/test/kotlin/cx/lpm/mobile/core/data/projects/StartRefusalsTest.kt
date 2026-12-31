package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class StartRefusalsTest {
    private fun TestScope.settle() = testScheduler.runCurrent()

    private fun FakeSocket.projects(vararg running: String) = receive(
        """{"t":"projects","projects":[{"name":"app","running":${running.isNotEmpty()},""" +
            """"allServices":[{"name":"web"},{"name":"worker"}],""" +
            """"services":[${running.joinToString(",") { """{"name":"$it"}""" }}]}]}"""
    )

    private fun FakeSocket.refuse(service: String?, why: String) {
        val names = service?.let { ""","name":"app","service":"$it"""" }.orEmpty()
        receive("""{"t":"toggleService","ok":false,"error":"$why"$names}""")
    }

    private fun ProjectsStore.reason(service: String) =
        state.value.startRefusals["app"]?.get(service)

    private fun TestScope.harness(): Pair<SessionHarness, FakeSocket> {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf(LpmClient.SERVICE_RESTART_FEATURE))
        socket.projects("web")
        settle()
        return h to socket
    }

    @Test
    fun `a refused start stops spinning and says why until the service runs`() = runTest {
        val (h, socket) = harness()
        val store = h.projects
        store.launchService("app", "worker")
        assertEquals(mapOf("worker" to true), store.state.value.pendingServiceToggle["app"])
        socket.refuse("worker", "worker needs KEY.")
        settle()
        assertTrue(store.state.value.pendingServiceToggle["app"].isNullOrEmpty())
        assertEquals("worker needs KEY.", store.reason("worker"))
        assertNull(h.session.alerts.alerts.value.actionError)
        socket.projects("web")
        settle()
        assertEquals("worker needs KEY.", store.reason("worker"))
        socket.projects("web", "worker")
        settle()
        assertNull(store.reason("worker"))
    }

    @Test
    fun `trying again takes the reason back`() = runTest {
        val (h, socket) = harness()
        val store = h.projects
        for (again in listOf<() -> Unit>(
            { store.launchService("app", "worker") },
            { store.launch("app", "") }
        )) {
            store.launchService("app", "worker")
            socket.refuse("worker", "no")
            settle()
            assertEquals("no", store.reason("worker"))
            again()
            assertNull(store.reason("worker"))
        }
    }

    @Test
    fun `an older Mac's answer is for the oldest toggle still out`() = runTest {
        val (h, socket) = harness()
        val store = h.projects
        socket.projects()
        settle()
        store.launchService("app", "web")
        store.launchService("app", "worker")
        socket.receive("""{"t":"toggleService","ok":true}""")
        socket.refuse(null, "taken")
        settle()
        assertNull(store.reason("web"))
        assertEquals("taken", store.reason("worker"))
    }

    @Test
    fun `a project that won't start says why in the alert`() = runTest {
        val (h, socket) = harness()
        h.projects.launch("app", "")
        socket.receive("""{"t":"start","ok":false,"error":"port 3000 is taken","name":"app"}""")
        settle()
        assertTrue(h.projects.state.value.pendingRun.isEmpty())
        assertEquals("port 3000 is taken", h.session.alerts.alerts.value.actionError)
    }
}
