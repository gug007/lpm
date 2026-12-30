package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The demo Mac keeps days as todos_day.rs does; its clock reads Thursday, October 15, 2026. */
@OptIn(ExperimentalCoroutinesApi::class)
class DemoTodosTest {
    private fun DemoHarness.change(t: String, vararg fields: Pair<String, Any?>): Dict =
        exchange(0.2, t, *fields).single("todos")

    private fun Dict.waiting(): List<Dict> = dictList("items")
        .filter { it.string("status") == "todo" }
        .sortedWith(
            compareBy<Dict> { it.long("rank") }.thenByDescending { it.long("createdAt") }
        )

    private fun Dict.order(): List<String?> = waiting().map { it.string("id") }

    private fun Dict.todo(id: String): Dict = dictList("items").single { it.string("id") == id }

    @Test
    fun `the sample list has one that waits`() = runTest {
        val list = DemoHarness(this).change("todos")
        val banner = list.todo("todo-8")
        assertEquals("blog", banner.string("project"))
        assertEquals("2026-11-02", banner.string("nextOn"))
        assertEquals("", banner.string("cameUp"))
        assertEquals("todo-8", list.order().last())
    }

    @Test
    fun `a dated one goes last, soonest first`() = runTest {
        val demo = DemoHarness(this)
        fun add(nextOn: String) =
            demo.change("todoAdd", "project" to "", "text" to "x", "nextOn" to nextOn)
        assertEquals(listOf("todo-new-1", "todo-8"), add("2026-10-20").order().takeLast(2))
        assertEquals(
            listOf("todo-new-1", "todo-8", "todo-new-2"),
            add("2026-12-29").order().takeLast(3)
        )
        val moved = demo.change("todoMove", "id" to "todo-8", "before" to "todo-2")
        assertEquals(listOf("todo-new-1", "todo-8", "todo-new-2"), moved.order().takeLast(3))
    }

    @Test
    fun `a new one is placed without counting the ones that wait`() = runTest {
        val demo = DemoHarness(this)
        listOf("todo-2", "todo-3", "todo-4").forEach {
            demo.change("todoUpdate", "id" to it, "nextOn" to "2026-12-29")
        }
        val added = demo.change("todoAdd", "project" to "", "text" to "Next")
        assertEquals(listOf("todo-5", "todo-6", "todo-new-1", "todo-8"), added.order().take(4))
    }

    @Test
    fun `today brings it to the top and says so, and any day lets it go`() = runTest {
        val demo = DemoHarness(this)
        val today = demo.change("todoUpdate", "id" to "todo-8", "nextOn" to "2026-10-15")
        assertEquals("todo-8", today.order().first())
        assertEquals("", today.todo("todo-8").string("nextOn"))
        assertEquals("2026-10-15", today.todo("todo-8").string("cameUp"))

        val held = demo.change("todoUpdate", "id" to "todo-8", "nextOn" to "2026-10-16")
        assertEquals("todo-8", held.order().last())
        assertEquals("", held.todo("todo-8").string("cameUp"))

        val any = demo.change("todoUpdate", "id" to "todo-8", "nextOn" to "")
        assertEquals("", any.todo("todo-8").string("nextOn"))
    }

    @Test
    fun `ticking keeps its day and running lets go of it`() = runTest {
        val demo = DemoHarness(this)
        val ticked = demo.change("todoUpdate", "id" to "todo-8", "status" to "done")
        assertEquals("2026-11-02", ticked.todo("todo-8").string("nextOn"))
        demo.change("todoUpdate", "id" to "todo-8", "status" to "todo")
        val running =
            demo.change("todoRun", "id" to "todo-8", "agent" to "claude", "where" to "here")
        assertEquals("running", running.todo("todo-8").string("status"))
        assertEquals("", running.todo("todo-8").string("nextOn"))
    }

    @Test
    fun `a run says how long its agent was at it`() = runTest {
        val demo = DemoHarness(this)
        val seeded = demo.change("todos")
        assertEquals("finished", seeded.todo("todo-1").string("ended"))
        assertEquals(14 * 60_000L, seeded.todo("todo-1").long("workedMs"))
        assertEquals("claude", seeded.todo("todo-7").string("agent"))
        assertEquals(seeded.todo("todo-7").long("doneAt"), seeded.todo("todo-7").long("endedAt"))

        val running =
            demo.change("todoRun", "id" to "todo-5", "agent" to "claude", "where" to "here")
        assertEquals(0L, running.todo("todo-5").long("endedAt"))
        val before = demo.pushed.size
        demo.advance(4.2)
        val ended = demo.pushed.drop(before).last { it.t == "todos" }.frame.todo("todo-5")
        assertEquals("review", ended.string("status"))
        assertEquals(4_000L, ended.long("workedMs"))
        assertEquals(ended.long("runAt")!! + 4_000, ended.long("endedAt"))
    }

    @Test
    fun `one from the Inbox is given a project`() = runTest {
        val list =
            DemoHarness(this).change("todoUpdate", "id" to "todo-4", "project" to "blog")
        assertEquals("blog", list.todo("todo-4").string("project"))
    }

    @Test
    fun `one sent to an open tab waits in its prompt box until it's sent from there`() = runTest {
        val demo = DemoHarness(this)
        val tab = "demo-storefront-claude"
        val frames = demo.exchange(
            0.2,
            "todoRun",
            "id" to "todo-2",
            "where" to "tab",
            "tab" to tab,
            "send" to false
        )
        val waiting = frames.single("todos").todo("todo-2")
        assertEquals("todo", waiting.string("status"))
        assertEquals("storefront|$tab", waiting.string("tab"))
        val draft = frames.single("composerDraft")
        assertEquals(waiting.string("text"), draft.string("text"))
        assertEquals("todo-2", draft.string("todo"))

        val reworded = demo.exchange(0.2, "composerDraft", "id" to tab, "text" to "Retry it")
        assertEquals("todo-2", reworded.single("composerDraft").string("todo"))
        assertTrue(reworded.none { it.t == "todos" })

        val sent = demo.change("todoRun", "id" to "todo-2", "agent" to "claude", "tab" to tab)
        assertEquals("running", sent.todo("todo-2").string("status"))
        assertEquals("storefront|$tab", sent.todo("todo-2").string("tab"))
    }

    @Test
    fun `clearing the prompt it waits in lets it go`() = runTest {
        val demo = DemoHarness(this)
        val tab = "demo-storefront-claude"
        demo.change("todoRun", "id" to "todo-2", "where" to "tab", "tab" to tab, "send" to false)
        val cleared = demo.exchange(0.2, "composerDraft", "id" to tab, "text" to "")
        assertEquals(null, cleared.single("composerDraft").string("todo"))
        val free = cleared.single("todos").todo("todo-2")
        assertEquals("todo" to "", free.string("status") to free.string("tab"))
    }

    @Test
    fun `send now runs it on that tab, and a tab with no agent is refused`() = runTest {
        val demo = DemoHarness(this)
        val refused = demo.change(
            "todoRun",
            "id" to "todo-5",
            "where" to "tab",
            "tab" to "demo-storefront-1",
            "send" to true
        )
        assertEquals(
            "No agent tab called \"demo-storefront-1\" is open in storefront.",
            refused.string("error")
        )
        val running = demo.change(
            "todoRun",
            "id" to "todo-5",
            "where" to "tab",
            "tab" to "demo-storefront-claude",
            "send" to true
        )
        assertEquals("running", running.todo("todo-5").string("status"))
        assertEquals("claude", running.todo("todo-5").string("agent"))
    }

    @Test
    fun `what isn't a day is refused`() = runTest {
        val demo = DemoHarness(this)
        val refused = demo.change("todoUpdate", "id" to "todo-8", "nextOn" to "someday")
        assertEquals("\"someday\" isn't a day.", refused.string("error"))
        assertEquals("2026-11-02", refused.todo("todo-8").string("nextOn"))
        val add = demo.change("todoAdd", "text" to "x", "nextOn" to "2026-13-01")
        assertTrue(add.dictList("items").none { it.string("text") == "x" })
    }
}
