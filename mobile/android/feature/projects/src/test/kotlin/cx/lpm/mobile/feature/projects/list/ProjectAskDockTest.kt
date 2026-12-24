package cx.lpm.mobile.feature.projects.list

import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.feature.projects.project
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ProjectAskDockTest {
    private fun agent(
        id: String,
        state: AgentState = AgentState.NeedsYou,
        since: Long? = null,
        terminal: String? = "t"
    ) = ProjectAgentRow(
        id = id,
        state = state,
        title = id,
        provider = "Claude",
        terminalId = terminal,
        since = since,
        until = null
    )

    private fun ask(id: String, since: Long? = null, row: String = id) =
        ProjectAsk(id, row, project(id), null, agent(id, since = since), "t-$id")

    private fun out(ask: ProjectAsk, middle: Float, height: Float = 100f): AsksOutOfView {
        val rows = AgentEdgeRows()
        rows.placeAt(ask.row, middle, height)
        return rows.asksOutOfView(listOf(ask), scroll = 100, viewport = 600)
    }

    private val above = AsksOutOfView(above = setOf("a"))
    private val below = AsksOutOfView(below = setOf("a"))

    @Test
    fun `only agents waiting in a tab ask`() {
        val agents = listOf(
            agent("a"),
            agent("b", AgentState.Working),
            agent("c", terminal = null),
            agent("d").copy(seenAt = 1)
        )
        val asks = waitingAsks("p:api", project("api"), null, agents, asks = null)
        assertEquals(listOf("p:api/a"), asks.map { it.id })
        assertEquals("p:api/a", asks.single().row)
    }

    @Test
    fun `a row counts as gone once any of it is cut off`() {
        assertEquals(AsksOutOfView(), out(ask("a"), middle = 150f))
        assertEquals(AsksOutOfView(), out(ask("a"), middle = 650f))
        assertEquals(above, out(ask("a"), middle = 140f))
        assertEquals(below, out(ask("a"), middle = 660f))
    }

    @Test
    fun `a fraction of a pixel cuts nothing`() {
        assertEquals(AsksOutOfView(), out(ask("a"), middle = 149.5f))
        assertEquals(AsksOutOfView(), out(ask("a"), middle = 650.5f))
    }

    @Test
    fun `a row taller than the list goes by its middle`() {
        assertEquals(AsksOutOfView(), out(ask("a"), middle = 400f, height = 700f))
        assertEquals(above, out(ask("a"), middle = 90f, height = 700f))
        assertEquals(below, out(ask("a"), middle = 710f, height = 700f))
    }

    @Test
    fun `an ask folded away goes by the header it is under`() {
        assertEquals(above, out(ask("a", row = "g:1"), middle = 20f))
    }

    @Test
    fun `the keyboard moves no ask there was as it came up`() {
        val held = AsksOutOfView(above = setOf("typed in its dock"))
        val now = AsksOutOfView(below = setOf("typed in its row", "new"))
        assertEquals(
            AsksOutOfView(above = setOf("typed in its dock"), below = setOf("new")),
            now.holding(held, known = setOf("typed in its dock", "typed in its row"))
        )
    }

    @Test
    fun `an ask in view docks nowhere`() {
        assertTrue(askDocks(listOf(ask("a")), AsksOutOfView(), null, folded = false).isEmpty())
    }

    @Test
    fun `the longest wait comes first and the next is a step away`() {
        val asks = listOf(ask("new", 30), ask("unknown"), ask("old", 10))
        val out = AsksOutOfView(below = setOf("new", "unknown", "old"))
        val first = askDocks(asks, out, null, folded = false).single()
        assertEquals(listOf("old", "new"), listOf(first.ask.id, first.next))
        assertEquals(0 to 3, first.index to first.count)
        assertTrue(first.open)

        val last = askDocks(asks, out, "unknown", folded = false).single()
        assertEquals(listOf("unknown", "old"), listOf(last.ask.id, last.next))
        assertEquals(2, last.index)
    }

    @Test
    fun `one end opens at a time`() {
        val asks = listOf(ask("a", 20), ask("b", 10))
        val out = AsksOutOfView(above = setOf("a"), below = setOf("b"))
        val docks = askDocks(asks, out, null, folded = false)
        assertEquals(listOf(ListEnd.Above, ListEnd.Below), docks.map { it.end })
        assertEquals(listOf(false, true), docks.map { it.open })
        assertEquals(
            listOf(true, false),
            askDocks(asks, out, "a", folded = false).map { it.open }
        )
        assertEquals(
            listOf(false, false),
            askDocks(asks, out, "a", folded = true).map { it.open }
        )
    }

    @Test
    fun `a dock leaves rows beside it and a short list puts the answers first`() {
        assertEquals(396f, askDockMost(600f), 0.01f)
        assertEquals(228f, askDockMost(300f), 0.01f)
        assertEquals(320f, askDockMost(430f), 0.01f)
    }
}
