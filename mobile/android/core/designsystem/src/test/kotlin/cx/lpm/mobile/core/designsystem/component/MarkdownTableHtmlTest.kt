package cx.lpm.mobile.core.designsystem.component

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** What an answer's table and code offer to do with them (the desktop's tableCopy.test.ts). */
class MarkdownTableHtmlTest {
    private fun table(markdown: String): Pair<String, MarkdownTable> {
        val block = MarkdownBlock.parse(markdown).single()
        return block.text to (block.kind as MarkdownBlock.Kind.Table).table
    }

    @Test
    fun aTableIsCopiedAsTheAgentWroteIt() {
        val written = "| Page | Visits |\n|---|--:|\n| `/docs` | **18,420** |"
        assertEquals(written, table(written).first)
    }

    @Test
    fun aSpreadsheetGetsTheCellsWithoutTheirMarkup() {
        assertEquals(
            "<table><tr><th>Page</th><th>Share</th></tr>" +
                "<tr><td>a &lt; b</td><td>31%</td></tr></table>",
            table("| Page | Share |\n|---|---|\n| `a < b` | **31%** |").second.html()
        )
    }

    @Test
    fun aDiffOffersToWrapForItsOwnWordsNotItsSigns() {
        assertFalse(MarkdownCodeInfo.diffOffersWrap("@@ -1 +1 @@ ${"x".repeat(200)}\n+short"))
        assertTrue(MarkdownCodeInfo.diffOffersWrap("@@ -1 +1 @@\n+${"word ".repeat(40)}"))
    }
}
