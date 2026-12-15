package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationViewMode.Detailed
import cx.lpm.mobile.core.model.ConversationViewMode.Focus
import cx.lpm.mobile.core.model.ConversationViewMode.Normal
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test

/** The desktop's conversation/viewRows.test.ts and iOS's ConversationDrawnRowTests. */
class ConversationViewRowTest {
    private fun prompt(id: String, at: Long? = null) = ConversationItem(id, Kind.Prompt(id, 0), at)

    private fun text(id: String, at: Long? = null) = ConversationItem(id, Kind.Text(id), at)

    private fun tool(id: String, what: String, path: String = "", at: Long? = null) =
        ConversationItem(
            id,
            Kind.Tool(
                ConversationTool(
                    what, "Did", "", false, path, null, null, "",
                    ConversationTool.State.Done
                )
            ),
            at
        )

    private val turn = listOf(
        prompt("p1"),
        tool("r1", "read"),
        tool("r2", "read"),
        text("m1"),
        tool("e1", "edit", "a.ts"),
        tool("x1", "run"),
        text("a1")
    )
    private val rows =
        ConversationRow.rows(turn + listOf(prompt("p2"), tool("x2", "run"), text("a2")))

    private fun viewed(
        mode: ConversationViewMode,
        rows: List<ConversationRow> = this.rows,
        opened: Set<String> = emptySet(),
        shut: Set<String> = emptySet()
    ) = ConversationViewRows { null }.of(rows, mode, opened, shut)

    private fun List<ConversationViewRow>.ids() = map { it.id }

    @Test
    fun `draws today's rows in the normal view`() {
        assertEquals(rows.map { ConversationViewRow(it) }, viewed(Normal))
    }

    @Test
    fun `leaves the prompts and the answers in the focus view`() {
        assertEquals(listOf("p1", "a1", "p2", "a2"), viewed(Focus).ids())
        assertEquals(
            listOf("p1", "work:p1", "a1", "p2", "a2"),
            viewed(Focus, opened = setOf("work:p1")).ids()
        )
    }

    @Test
    fun `leaves how long a turn took to its reply in the focus view`() {
        val rows = ConversationRow.rows(
            listOf(
                prompt("p", 0),
                tool("r", "read", at = 1_000),
                tool("x", "run", at = 2_000),
                text("a", 3_000)
            )
        )
        fun workLine(mode: ConversationViewMode) =
            viewed(mode, rows).firstNotNullOf { it.row as? ConversationRow.Reply }.meta?.workLine
        assertEquals(true, workLine(Normal))
        assertEquals(false, workLine(Focus))
    }

    @Test
    fun `draws each step as a row of its own under its turn's line in the detailed view`() {
        val shown = viewed(Detailed)
        assertEquals(
            listOf(
                "p1", "work:p1", "steps:r1", "steps:r2", "m1", "steps:e1", "steps:x1", "a1",
                "p2", "steps:x2", "a2"
            ),
            shown.ids()
        )
        assertEquals(5, shown.count { it.inWork })
        assertEquals(
            listOf(
                ConversationStepJoins(below = true),
                ConversationStepJoins(above = true),
                ConversationStepJoins(below = true),
                ConversationStepJoins(above = true),
                ConversationStepJoins()
            ),
            shown.mapNotNull { it.joins }
        )
        assertEquals("steps:e1", shown.holder("e1")?.id)
    }

    @Test
    fun `keeps work the reader shut on one line in the detailed view`() {
        assertEquals(
            listOf("p1", "work:p1", "a1", "p2", "steps:x2", "a2"),
            viewed(Detailed, shut = setOf("work:p1")).ids()
        )
    }

    @Test
    fun `opens the steps the agent has written past in the turn it's on`() {
        val live = ConversationRow.rows(
            listOf(
                prompt("p"),
                tool("e1", "edit"),
                tool("e2", "edit"),
                text("t"),
                tool("x", "run")
            ),
            live = true
        )
        assertEquals(
            listOf("p", "steps:e1", "steps:e2", "t", "steps:x"),
            viewed(Detailed, live).ids()
        )
    }

    @Test
    fun `finds where the reader is once the view changes`() {
        val (normal, focus, detailed) = listOf(Normal, Focus, Detailed).map { viewed(it) }
        assertEquals("p2", focus.standIn("p2", normal, rows))
        assertEquals("work:p1", detailed.standIn("work:p1", normal, rows))
        assertEquals("work:p1", normal.standIn("steps:x1", detailed, rows))
        assertEquals("a1", focus.standIn("steps:x1", detailed, rows))
        assertEquals("a1", focus.standIn("work:p1", normal, rows))
        assertEquals("a2", focus.rowAt("x2", rows))
        assertNull(focus.rowAt("gone", rows))
    }

    @Test
    fun `places a pin in its own row in the detailed view and in its turn's work elsewhere`() {
        fun row(mode: ConversationViewMode, shut: Set<String> = emptySet()) = PlacedPin.place(
            listOf(ConversationPin("m1", label = "m1")),
            viewed(mode, shut = shut).pinnable(rows, mode),
            more = false
        ).single()
        assertEquals(PlacedPin(ConversationPin("m1", label = "m1"), "m1"), row(Detailed))
        assertEquals("work:p1" to true, row(Normal).let { it.row to it.folded })
        assertEquals("work:p1" to true, row(Focus).let { it.row to it.folded })
        assertEquals("work:p1" to true, row(Detailed, setOf("work:p1")).let { it.row to it.folded })
    }

    @Test
    fun `draws a row that hasn't changed as before`() {
        val made = ConversationViewRows { null }
        val live = listOf(prompt("p"), tool("e1", "edit"), tool("e2", "edit"))
        val keep = ConversationDrawnRows()
        fun detailed(items: List<ConversationItem>) =
            made.of(keep.keep(ConversationRow.rows(items, live = true)), Detailed)
        val before = detailed(live).associateBy { it.id }
        val after = detailed(live + tool("e3", "edit")).associateBy { it.id }
        assertSame(before["p"]?.row, after["p"]?.row)
        assertSame(before["steps:e1"]?.row, after["steps:e1"]?.row)
        assertEquals(ConversationStepJoins(above = true, below = true), after["steps:e2"]?.joins)
        assertSame(before["p"]?.row, made.of(listOf(before.getValue("p").row), Focus).single().row)
    }
}
