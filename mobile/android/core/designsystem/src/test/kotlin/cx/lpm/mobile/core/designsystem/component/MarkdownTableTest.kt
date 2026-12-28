package cx.lpm.mobile.core.designsystem.component

import org.junit.Assert.assertEquals
import org.junit.Test

/** Pipe tables, quotes and task lists, as the desktop's chat draws them (iOS `MarkdownTableTests`). */
class MarkdownTableTest {
    private val reply = listOf(
        "Here's a quick look:",
        "",
        "| Product | Size | Price |",
        "|:--------|:----:|------:|",
        "| House Blend | 12 oz | \$14.99 |",
        "| Espresso \\| Roast | 2 lb |",
        "",
        "> **Tip:** Grind right before you brew.",
        "> Keep them sealed.",
        "",
        "- [x] Order beans",
        "- [ ] Grind beans",
        "- Brew"
    ).joinToString("\n")

    @Test
    fun aPipeTableIsATableWithItsAlignsAndRowsTheHeadersWidth() {
        val blocks = MarkdownBlock.parse(reply, labels = true)
        val table = (blocks[1].kind as MarkdownBlock.Kind.Table).table
        assertEquals(listOf("Product", "Size", "Price"), table.header)
        assertEquals(
            listOf(
                MarkdownTable.Align.Leading,
                MarkdownTable.Align.Center,
                MarkdownTable.Align.Trailing
            ),
            table.aligns
        )
        assertEquals(
            listOf(
                listOf("House Blend", "12 oz", "\$14.99"),
                listOf("Espresso | Roast", "2 lb", "")
            ),
            table.rows
        )
        assertEquals(4, blocks[1].text.split("\n").size)
    }

    @Test
    fun aQuoteKeepsItsLinesWithoutTheirMarkers() {
        val blocks = MarkdownBlock.parse(reply, labels = true)
        assertEquals(MarkdownBlock.Kind.Quote, blocks[2].kind)
        assertEquals("**Tip:** Grind right before you brew.\nKeep them sealed.", blocks[2].text)
    }

    @Test
    fun aTaskListsItemsAreTickedOrOpen() {
        val items = MarkdownBlock.parse(reply).mapNotNull { block ->
            val marker =
                (block.kind as? MarkdownBlock.Kind.ListItem)?.marker ?: return@mapNotNull null
            val task = MarkdownBlock.task(marker)?.let { if (it) "done" else "open" } ?: marker
            "$task ${block.text}"
        }
        assertEquals(listOf("done Order beans", "open Grind beans", "• Brew"), items)
    }

    @Test
    fun rowsWithoutADelimiterRowStayAParagraph() {
        val blocks = MarkdownBlock.parse("| a | b |\n| c | d |")
        assertEquals(listOf(MarkdownBlock.Kind.Paragraph), blocks.map { it.kind })
    }

    @Test
    fun aTableEndsAtALineWithoutCells() {
        val blocks = MarkdownBlock.parse("| a |\n|---|\n| 1 |\nAfter it.")
        assertEquals(2, blocks.size)
        assertEquals("After it.", blocks[1].text)
    }

    @Test
    fun plainTextKeepsTheCellsApartByTabs() {
        assertEquals("a\tb\n1\t2", markdownPlainText("| a | b |\n|---|---|\n| 1 | 2 |"))
        assertEquals(
            "Test\tResult\nLogin\tpassed",
            markdownPlainText("| Test | Result |\n|---|---|\n| **Login** | `passed` |")
        )
    }
}
