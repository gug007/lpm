package cx.lpm.mobile.core.ui.diff

import cx.lpm.mobile.core.model.PrLineNote
import org.junit.Assert.assertEquals
import org.junit.Test

class DiffBlockSplitTest {
    private val parsed = ParsedDiff.parse("@@ -1,2 +1,4 @@\n a\n+b\n+c\n d", "ts")

    @Test
    fun `a block is cut under its commented lines`() {
        val block = parsed.blocks[0]
        val pieces = block.split(after = setOf(block.lines[1].id))
        assertEquals(
            listOf(
                listOf(DiffLineKind.Context, DiffLineKind.Added),
                listOf(DiffLineKind.Added, DiffLineKind.Context)
            ),
            pieces.map { it.rows }
        )
        assertEquals(block.code, pieces.joinToString("\n") { it.code })
        assertEquals(block.gutter, pieces.joinToString("\n") { it.gutter })
        assertEquals(listOf(block), block.split(after = emptySet()))
    }

    @Test
    fun `a removed line goes by its old number and a hunk takes none`() {
        val lines = ParsedDiff.parse("@@ -3,2 +9,2 @@ body\n-gone()\n+here()\n same()", "ts").lines
        assertEquals(
            listOf(
                null,
                NoteSpot(PrLineNote.Side.LEFT, 3),
                NoteSpot(PrLineNote.Side.RIGHT, 9),
                NoteSpot(PrLineNote.Side.RIGHT, 10)
            ),
            lines.map { it.noteSpot }
        )
    }
}
