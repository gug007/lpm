package cx.lpm.mobile.core.model

import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The desktop's rows.test.ts and workTally.test.ts on subagents sent off together, a
 * finished turn's edits as one line, its work by kind and its reply's meta.
 */
class ConversationGroupsTest {
    private val zone = ZoneId.of("America/New_York")
    private val today = LocalDate.of(2026, 12, 2)
    private val now = today.atTime(12, 0).atZone(zone).toInstant().toEpochMilli()

    private fun entry(json: String): ConversationItem =
        ConversationItem.parse(Json.parseToJsonElement(json).jsonObject)!!

    private fun prompt(id: String, turn: String? = null): ConversationItem = entry(
        """{"id":"$id","kind":"prompt","text":"$id"${turn?.let {
            ""","turn":$it"""
        } ?: ""}}"""
    )

    private fun text(id: String, minutes: Int? = null): ConversationItem {
        val at = minutes?.let { ""","at":${now + it * 60_000L}""" } ?: ""
        return entry("""{"id":"$id","kind":"text","text":"$id"$at}""")
    }

    private fun tool(id: String, what: String, extra: String = ""): ConversationItem {
        val state = if (extra.contains("\"state\"")) "" else ""","state":"done""""
        return entry("""{"id":"$id","kind":"tool","what":"$what","verb":"Ran"$state$extra}""")
    }

    private fun agent(id: String, state: String = "done") = tool(
        id,
        "other",
        ""","subject":"$id","state":"$state","agent":{"kind":"Explore","steps":3}"""
    )

    private fun edit(id: String, path: String, state: String = "done") =
        tool(id, "edit", ""","path":"$path","state":"$state","added":2,"removed":1""")

    private fun rows(items: List<ConversationItem>, live: Boolean = false) =
        ConversationRow.rows(items, live, zone, today)

    private fun agentRow(item: ConversationItem) =
        ConversationRow.Agent(item, item.tool!!, item.tool!!.agent!!)

    @Test
    fun `puts subagents sent off together on one card`() {
        val items = listOf(
            prompt("p"),
            agent("a1"),
            agent("a2"),
            agent("a3"),
            tool("r1", "read"),
            agent("a4")
        )
        val drawn = rows(items, live = true)
        assertEquals(listOf("p", "agents:a1", "steps:r1", "a4"), drawn.map { it.id })
        assertEquals(ConversationRow.Agents(items.subList(1, 4).map(::agentRow)), drawn[1])
        assertTrue(drawn[1].holds("a2"))
        assertEquals(agentRow(items[5]), drawn[3])
    }

    @Test
    fun `merges a finished turn's edits into one line, but not the live one's`() {
        val items = listOf(
            prompt("p"),
            edit("e1", "a.ts"),
            edit("e2", "a.ts"),
            edit("e3", "b.ts", state = "failed"),
            edit("e4", "c.ts"),
            tool("x1", "run")
        )
        val done = rows(items + text("t"))
        val work = (done[1] as ConversationRow.Work).work
        val steps = (work.rows.first() as ConversationRow.Steps).steps
        assertEquals(listOf("edits:e1", "e3", "e4", "x1"), steps.map { it.id })
        assertEquals(ConversationStep.Edits(listOf(items[1], items[2])), steps.first())
        val live = (rows(items, live = true).last() as ConversationRow.Steps).steps
        assertEquals(listOf("e1", "e2", "e3", "e4", "x1"), live.map { it.id })
    }

    @Test
    fun `adds up merged edits by file`() {
        val sum = ConversationEditsSum.of(
            listOf(edit("e1", "a.ts"), edit("e2", "a.ts"), edit("e3", "b.ts"), tool("e4", "edit"))
        )
        assertEquals(3, sum.files)
        assertEquals(6, sum.added)
        assertEquals(3, sum.removed)
        assertEquals("Edited 3 files", sum.label)
        assertEquals("Edited 1 file", ConversationEditsSum.of(listOf(edit("e1", "a.ts"))).label)
    }

    @Test
    fun `tallies a turn's work by kind, counting agents and edited files`() {
        val items = listOf(
            prompt("p"),
            agent("a"),
            tool("r1", "read"),
            tool("r2", "read"),
            tool("s", "search"),
            edit("e1", "a.ts"),
            edit("e2", "a.ts"),
            edit("e3", "b.ts"),
            tool("x", "run"),
            tool("w", "other"),
            tool("k", "think"),
            tool("todo", "other", ""","todos":[{"text":"a","state":"done"}]"""),
            text("t")
        )
        val tally = (rows(items)[1] as ConversationRow.Work).work
        assertEquals(
            listOf("1 agent", "read 2", "searched 1", "edited 2", "ran 1", "1 more"),
            tally.parts.map { it.text }
        )
    }

    @Test
    fun `leaves out the kinds of work there was none of`() {
        fun parts(vararg work: ConversationItem) =
            (rows(listOf(prompt("p")) + work + text("t"))[1] as ConversationRow.Work).work.parts
                .map { it.text }
        val more = (1..4).map { tool("w$it", "other") }.toTypedArray()
        assertEquals(listOf("2 agents", "4 more"), parts(agent("a1"), agent("a2"), *more))
        assertEquals(
            listOf("read 1", "ran 2"),
            parts(tool("r", "read"), tool("x1", "run"), tool("x2", "run"))
        )
    }

    @Test
    fun `gives a finished turn's reply its meta, and the live one none`() {
        val items = listOf(
            prompt("p", turn = """{"model":"claude-fable-5-2","effort":"high"}"""),
            tool("r", "read"),
            text("t", minutes = 5)
        )
        val meta = (rows(items).last() as ConversationRow.Reply).meta
        assertEquals("claude-fable-5-2", meta?.turn?.model)
        assertEquals("high", meta?.turn?.effort)
        assertNotNull(meta?.at)
        assertTrue(rows(items, live = true).none { it is ConversationRow.Reply })
    }
}
