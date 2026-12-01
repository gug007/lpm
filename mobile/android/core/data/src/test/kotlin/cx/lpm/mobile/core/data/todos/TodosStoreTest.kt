package cx.lpm.mobile.core.data.todos

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.TodoScope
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
class TodosStoreTest {
    private class Fixture(val h: SessionHarness, val socket: FakeSocket) {
        val store: TodosStore = h.session.store()
        val state: TodosState get() = store.state.value

        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }
    }

    private fun TestScope.ready(offered: Boolean = true): Fixture {
        val h = SessionHarness(this)
        val features = if (offered) listOf(LpmClient.TODOS_FEATURE) else emptyList()
        return Fixture(h, h.connectReady(features))
    }

    private fun todo(id: String, rank: Int, status: String = "todo") =
        """{"id":"$id","project":"web","text":"$id","status":"$status","rank":$rank,"createdAt":1}"""

    private fun list(rev: Int, vararg items: String, error: String? = null) =
        """{"t":"todos","rev":$rev,"ok":${error == null},""" +
            (error?.let { """"error":"$it",""" } ?: "") +
            """"items":[${items.joinToString(",")}]}"""

    @Test
    fun `a Mac that keeps to-dos is asked for them once it's ready`() = runTest {
        val f = ready()
        assertTrue(f.state.available)
        assertEquals(1, f.socket.sentOf("todos").size)
        f.receive(list(1, todo("a", 0), todo("b", 1, "done")))
        assertTrue(f.state.loaded)
        assertEquals(1, f.state.openCount)
    }

    @Test
    fun `a Mac without them offers none and isn't asked`() = runTest {
        val f = ready(offered = false)
        assertFalse(f.state.available)
        assertTrue(f.socket.sentOf("todos").isEmpty())
    }

    @Test
    fun `a list no newer than the one shown is dropped but its refusal still shows`() = runTest {
        val f = ready()
        f.receive(list(4, todo("a", 0), todo("b", 1)))
        f.receive(list(4, todo("a", 0), error = "That to-do is gone."))
        assertEquals(listOf("a", "b"), f.state.items.map { it.id })
        assertEquals("That to-do is gone.", f.state.error)
        f.store.clearError()
        assertNull(f.state.error)
    }

    @Test
    fun `moving one to the top puts it before the first waiting one`() = runTest {
        val f = ready()
        f.receive(list(1, todo("a", 0), todo("b", 1), todo("c", 2)))
        f.store.moveToTop(f.state.items.first { it.id == "c" }, TodoScope.All)
        val sent = f.socket.sentOf("todoMove").single()
        assertEquals("c", sent.string("id"))
        assertEquals("a", sent.string("before"))
    }
}
