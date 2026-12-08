package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's stepsOver.test.ts: the steps the agent has written past in its turn. */
class ConversationStepsOverTest {
    private fun entry(json: String): ConversationItem =
        ConversationItem.parse(Json.parseToJsonElement(json).jsonObject)!!

    private fun prompt(id: String) = entry("""{"id":"$id","kind":"prompt","text":"$id"}""")

    private fun text(id: String) = entry("""{"id":"$id","kind":"text","text":"$id"}""")

    private fun tool(id: String, what: String, state: String = "done", extra: String = "") = entry(
        """{"id":"$id","kind":"tool","what":"$what","verb":"Ran","state":"$state"$extra}"""
    )

    private fun edit(id: String, state: String = "done", path: String = id) =
        tool(id, "edit", state, ""","path":"$path.ts","added":2,"removed":1""")

    private fun rows(
        vararg items: ConversationItem,
        live: Boolean = true,
        splitAt: String? = null
    ) = ConversationRow.rows(items.toList(), live, splitAt = splitAt)

    private fun over(rows: List<ConversationRow>) =
        rows.filter { it is ConversationRow.Steps && it.over }.map { it.id }

    @Test
    fun `fold in the turn it's on, the steps after its newest words staying open`() {
        val before = arrayOf(
            prompt("p"),
            text("t1"),
            edit("e1"),
            edit("e2"),
            tool("x1", "run")
        )
        val drawn = rows(
            *before,
            text("t2"),
            edit("e3"),
            edit("e4"),
            text("t3"),
            tool("r1", "read"),
            edit("e5")
        )
        assertEquals(
            listOf("p", "t1", "steps:e1", "t2", "steps:e3", "t3", "steps:r1"),
            drawn.map { it.id }
        )
        assertEquals(listOf("steps:e1", "steps:e3"), over(drawn))
        assertTrue(drawn[2].holds("e2"))
        assertEquals(emptyList<String>(), over(rows(*before)))
    }

    @Test
    fun `keep their row, which draws again only as they fold`() {
        val items = arrayOf(prompt("p"), edit("e1"), edit("e2"))
        val before = rows(*items)[1]
        val after = rows(*items, text("t"))[1]
        assertEquals(before.id, after.id)
        assertNotEquals(before, after)
        assertEquals(after, rows(*items, text("t"), edit("e3"))[1])
    }

    @Test
    fun `stay when they're one line already, a thought's aside`() {
        val none = emptyList<String>()
        assertEquals(none, over(rows(prompt("p"), tool("x", "run"), text("t"))))
        assertEquals(
            none,
            over(rows(prompt("p"), tool("r1", "read"), tool("r2", "read"), text("t")))
        )
        assertEquals(none, over(rows(prompt("p"), tool("k", "think"), tool("x", "run"), text("t"))))
    }

    @Test
    fun `stay while one still runs`() {
        val drawn = rows(prompt("p"), edit("e1"), tool("x", "run", "running"), text("t"))
        assertEquals(emptyList<String>(), over(drawn))
    }

    @Test
    fun `stay when the failures under the line would make it no shorter`() {
        val failed = edit("f1", "failed")
        assertEquals(
            emptyList<String>(),
            over(rows(prompt("p"), edit("e1"), failed, text("t")))
        )
        assertEquals(
            listOf("steps:e1"),
            over(rows(prompt("p"), edit("e1"), edit("e2"), failed, text("t")))
        )
        assertEquals(
            listOf("steps:f1"),
            over(rows(prompt("p"), failed, edit("f2", path = "f1"), text("t")))
        )
    }

    @Test
    fun `leave subagents and plans where they are`() {
        val drawn = rows(
            prompt("p"),
            edit("e1"),
            edit("e2"),
            tool("a", "other", extra = ""","agent":{"kind":"Explore"}"""),
            tool("d", "other", extra = ""","plan":"# Plan""""),
            text("t")
        )
        assertEquals(listOf("p", "steps:e1", "a", "d", "t"), drawn.map { it.id })
        assertEquals(listOf("steps:e1"), over(drawn))
    }

    @Test
    fun `break where the reader's new entries start, each part by its own length`() {
        val items = arrayOf(prompt("p"), edit("e1"), edit("e2"), edit("e3"), text("t"))
        assertEquals(listOf("steps:e1"), over(rows(*items, splitAt = "e3")))
    }

    @Test
    fun `go behind the turn's one line when it ends, and stay folded without its prompt`() {
        val items = listOf(prompt("p"), edit("e1"), edit("e2"), text("t1"), edit("e3"), text("t2"))
        val done = rows(*items.toTypedArray(), live = false)
        assertEquals(listOf("p", "work:p", "t2"), done.map { it.id })
        assertEquals(emptyList<String>(), over((done[1] as ConversationRow.Work).work.rows))
        val cut = items.drop(1).toTypedArray()
        assertEquals(listOf("steps:e1"), over(rows(*cut)))
        assertEquals(listOf("steps:e1"), over(rows(*cut, live = false)))
        assertEquals(
            listOf("steps:e1"),
            over(rows(*items.subList(1, 4).toTypedArray(), live = false))
        )
    }

    @Test
    fun `say what they came to on the line they fold behind`() {
        val steps = rows(
            prompt("p"),
            edit("e1"),
            edit("e2"),
            tool("x", "run", "failed"),
            text("t")
        )[1] as ConversationRow.Steps
        assertEquals(listOf("edited 2", "ran 1"), steps.work.parts.map { it.text })
        assertEquals("1 failed", steps.work.failedLabel)
        assertEquals(listOf(steps.copy(over = false)), steps.work.rows)
        assertEquals(ConversationEditsSum(files = 2, added = 4, removed = 2), steps.edits)
    }
}
