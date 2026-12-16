package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's conversation/chatPins.test.ts and iOS's ConversationPinTests. */
class ConversationPinTest {
    private fun prompt(id: String) = ConversationItem(id, Kind.Prompt(id, 0))

    private fun text(id: String, text: String = id) = ConversationItem(id, Kind.Text(text))

    private fun step(id: String) = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                "run",
                "Ran",
                "ls",
                true,
                "",
                null,
                null,
                "",
                ConversationTool.State.Done
            )
        )
    )

    /** A finished turn whose first words are folded with its work, then a short one. */
    private val rows = ConversationRow.rows(
        listOf(prompt("p1"), text("early"), step("s1"), text("a1"), prompt("p2"), text("a2"))
    )

    private fun place(vararg ids: String, more: Boolean = false) =
        PlacedPin.place(ids.map { ConversationPin(it, label = it) }, rows, more)

    @Test
    fun `places pins in the chat's order and finds the one folded with its turn's work`() {
        val placed = place("a2", "early", "p1")
        assertEquals(listOf("p1", "early", "a2"), placed.map { it.id })
        assertEquals(listOf(false, true, false), placed.map { it.folded })
        assertEquals("work:p1", placed[1].row)
    }

    @Test
    fun `puts pins not loaded yet first and drops rewound ones once everything is`() {
        assertEquals(listOf(null, "a1"), place("far", "a1", more = true).map { it.row })
        assertEquals(listOf("a1"), place("far", "a1").map { it.id })
    }

    @Test
    fun `drops a pin rewound away while older messages aren't loaded`() {
        val pins = listOf(
            ConversationPin("older", at = 1, label = "older"),
            ConversationPin("rewound", at = 9, label = "rewound"),
            ConversationPin("a1", label = "a1")
        )
        val placed = PlacedPin.place(pins, rows, more = true, since = 5)
        assertEquals(listOf("older", "a1"), placed.map { it.id })
    }

    @Test
    fun `shows the last pin above the top of the screen`() {
        val placed = place("p1", "a1", "a2")
        fun shown(top: String?, vararg above: String) =
            PlacedPin.shown(placed, rows, top, above.toSet())
        assertEquals(1, shown("a2"))
        assertEquals(2, shown("a2", "a2"))
        assertEquals(0, shown("a1"))
        // At the first one, the last comes round again.
        assertEquals(2, shown("p1"))
        assertEquals(2, shown(null))
        assertNull(PlacedPin.shown(emptyList(), rows, null, emptySet()))
    }

    @Test
    fun `a pin not loaded yet is above everything`() {
        assertEquals(
            0,
            PlacedPin.shown(place("far", "a2", more = true), rows, "p1", emptySet())
        )
    }

    @Test
    fun `a reply written in pieces is pinned with all of its words`() {
        val message = PinnableMessage.of(text("b", "Done."), listOf(text("a", "First.")))
        assertEquals(listOf("b", "a"), message?.ids)
        assertEquals("First.\n\nDone.", message?.text)
        assertNull(PinnableMessage.of(step("s")))
    }
}
