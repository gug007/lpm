package cx.lpm.mobile.core.data.todos

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.session.UNDO_CLOSE_MS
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

    private fun TestScope.ready(
        offered: Boolean = true,
        takesDay: Boolean = true,
        runsInTabs: Boolean = false
    ): Fixture {
        val h = SessionHarness(this)
        val features = buildList {
            if (offered) add(LpmClient.TODOS_FEATURE)
            if (offered && takesDay) add(LpmClient.TODOS_NEXT_ON_FEATURE)
            if (runsInTabs) add(LpmClient.TODO_RUN_IN_TAB_FEATURE)
        }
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
        assertFalse(f.state.unsupported)
        assertEquals(1, f.socket.sentOf("todos").size)
        f.receive(list(1, todo("a", 0), todo("b", 1, "done")))
        assertTrue(f.state.loaded)
        assertEquals(1, f.state.openCount)
    }

    @Test
    fun `what a run left is asked for only to review and only where it's told`() = runTest {
        val h = SessionHarness(this)
        val f = Fixture(
            h,
            h.connectReady(listOf(LpmClient.TODOS_FEATURE, LpmClient.TODO_RESULT_FEATURE))
        )
        f.receive(list(1, todo("a", 0, "review"), todo("b", 1)))
        f.state.items.forEach(f.store::loadResult)
        assertEquals(listOf("a"), f.socket.sentOf("todoResult").map { it.string("id") })
        f.receive(
            """{"t":"todoResult","id":"a","ok":true,"project":"web","tab":"","answer":"Done."}"""
        )
        assertEquals("Done.", f.state.results["a"]?.answer)
        assertNull(f.state.results["a"]?.tabRef)
        f.receive(list(2, todo("a", 0, "review"), todo("b", 1)))
        assertEquals("Done.", f.state.results["a"]?.answer)
        f.receive(list(3, todo("a", 0, "running"), todo("b", 1)))
        assertNull(f.state.results["a"])

        val older = ready()
        older.receive(list(1, todo("a", 0, "review")))
        older.store.loadResult(older.state.items.single())
        assertTrue(older.socket.sentOf("todoResult").isEmpty())
    }

    @Test
    fun `a Mac without them offers none and isn't asked`() = runTest {
        val f = ready(offered = false)
        assertFalse(f.state.available)
        assertTrue(f.state.unsupported)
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
    fun `a prompt that is a to-do runs it on the tab it was sent from`() = runTest {
        val f = ready(runsInTabs = true)
        f.receive(list(1, todo("a", 0), todo("b", 1, "running")))
        f.receive(
            """{"t":"terminals","project":"web","terminals":""" +
                """[{"id":"web-2","project":"web","label":"Codex","cli":"codex"}]}"""
        )
        f.store.noteSent("b", "web-2")
        f.store.noteSent("gone", "web-2")
        assertTrue("one that ran or is gone starts nothing", f.socket.sentOf("todoRun").isEmpty())

        f.store.noteSent("a", "web-2")
        val run = f.socket.sentOf("todoRun").single()
        assertEquals(
            listOf("a", "codex", "web-2"),
            listOf("id", "agent", "tab").map { run.string(it) }
        )
        assertNull(run.string("where"))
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

    @Test
    fun `a day is sent with a new one and for one already there`() = runTest {
        val f = ready()
        assertTrue(f.state.takesDay)
        f.store.add("web", "Later", "2026-12-29")
        f.store.add("web", "Any time")
        assertEquals(
            listOf("2026-12-29", null),
            f.socket.sentOf("todoAdd").map { it.string("nextOn") }
        )
        f.receive(list(1, todo("a", 0)))
        f.store.setNextOn(f.state.items.single(), "2026-12-29")
        f.store.setNextOn(f.state.items.single(), "")
        val sent = f.socket.sentOf("todoUpdate")
        assertEquals(listOf("a", "a"), sent.map { it.string("id") })
        assertEquals(listOf("2026-12-29", ""), sent.map { it.string("nextOn") })
        assertEquals(listOf(null, null), sent.map { it.string("status") })
    }

    @Test
    fun `a Mac that predates days is never sent one`() = runTest {
        val f = ready(takesDay = false)
        assertTrue(f.state.available)
        assertFalse(f.state.takesDay)
        f.store.add("web", "Later", "2026-12-29")
        assertNull(f.socket.sentOf("todoAdd").single().string("nextOn"))
        f.receive(list(1, todo("a", 0)))
        f.store.setNextOn(f.state.items.single(), "2026-12-29")
        assertTrue(f.socket.sentOf("todoUpdate").isEmpty())
    }

    @Test
    fun `a deleted to-do is back in its place on Undo and the Mac never hears`() = runTest {
        val f = ready()
        f.receive(list(1, todo("a", 0), todo("b", 1), todo("c", 2)))
        f.store.remove(f.state.items[1])
        assertEquals(listOf("a", "c"), f.state.items.map { it.id })
        f.receive(list(2, todo("a", 0), todo("b", 1), todo("c", 2), todo("d", 3)))
        assertEquals(listOf("a", "c", "d"), f.state.items.map { it.id })
        f.store.undoRemove()
        assertEquals(listOf("a", "b", "c", "d"), f.state.items.map { it.id })
        f.h.scheduler.advanceTimeBy(UNDO_CLOSE_MS * 2)
        assertTrue(f.socket.sentOf("todoRemove").isEmpty())
    }

    @Test
    fun `deletes in a row go together once their Undo passes`() = runTest {
        val f = ready()
        f.receive(list(1, todo("a", 0), todo("b", 1), todo("c", 2)))
        f.store.remove(f.state.items[0])
        f.h.scheduler.advanceTimeBy(UNDO_CLOSE_MS - 1)
        f.store.remove(f.state.items[0])
        f.h.scheduler.advanceTimeBy(UNDO_CLOSE_MS - 1)
        assertTrue(f.socket.sentOf("todoRemove").isEmpty())
        f.h.scheduler.advanceTimeBy(2)
        assertEquals(listOf("a", "b"), f.socket.sentOf("todoRemove").map { it.string("id") })
        assertEquals(listOf("c"), f.state.items.map { it.id })
        assertTrue(f.state.removing.isEmpty())
    }
}
