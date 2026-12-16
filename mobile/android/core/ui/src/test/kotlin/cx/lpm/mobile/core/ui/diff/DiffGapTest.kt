package cx.lpm.mobile.core.ui.diff

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The unchanged lines a diff leaves out: how many, and putting them back. */
class DiffGapTest {
    private val file = (1..100).map { "line $it" }

    /** Line 30 changed, and a line added after the old line 60, in a file of 99. */
    private val diff = """
        @@ -29,3 +29,3 @@ func a() {
         line 29
        -old 30
        +line 30
         line 31
        @@ -60,2 +60,3 @@ func b() {
         line 60
        +line 61
         line 62
    """.trimIndent()

    private fun gap(place: DiffGap.Place, count: Int?, start: Int) = DiffGap(place, count, start)

    private fun gaps(diff: String) =
        ParsedDiff.parse(diff, "ts").blocks.filter { it.kind == DiffBlockKind.Hunk }.map { it.gap }

    private fun opened(vararg ranges: IntRange) =
        ParsedDiff.parse(checkNotNull(expandDiff(diff, file, ranges.toList())), "ts")

    @Test
    fun `each gap says how many lines it hides`() {
        assertEquals(
            listOf(gap(DiffGap.Place.Above, 28, 1), gap(DiffGap.Place.Between, 28, 32)),
            gaps(diff)
        )
        assertEquals(emptyList<DiffGap>(), gaps("@@ -0,0 +1,2 @@\n+a\n+b"))
        val unchanged = gaps("@@ -20,0 +21,1 @@\n+a\n@@ -22 +23 @@\n-b\n+c")
        assertEquals(listOf(20, 1), unchanged.map { it?.count })
        assertEquals(listOf(null), gaps("@@\n+a"))
    }

    @Test
    fun `opening a gap joins its hunks`() {
        val between = gap(DiffGap.Place.Between, 28, 32)
        val parsed = opened(*between.opening.toTypedArray())
        val left = parsed.blocks.filter { it.kind == DiffBlockKind.Hunk }.map { it.gap }
        assertEquals(listOf(gap(DiffGap.Place.Above, 28, 1)), left)
        assertEquals((29..62).toList(), parsed.lines.mapNotNull { it.newNumber })
        assertEquals(2, parsed.addedCount)
    }

    @Test
    fun `a long gap opens next to both changes`() {
        assertEquals(
            listOf(10..29, 50..69),
            gap(DiffGap.Place.Between, 60, 10).opening
        )
        val left = opened(1..5, 32..33, 58..59).blocks.filter { it.kind == DiffBlockKind.Hunk }
        assertEquals(
            listOf(gap(DiffGap.Place.Between, 23, 6), gap(DiffGap.Place.Between, 24, 34)),
            left.map { it.gap }
        )
        assertEquals(listOf("func a() {", "func b() {"), left.map { it.hunkContext })
    }

    @Test
    fun `the lines below end with the file`() {
        val parsed = ParsedDiff.parse(diff, "ts")
        assertNull("a hunk that ends early ends the file", parsed.gapBelow(null))
        assertEquals(gap(DiffGap.Place.Below, 38, 62), parsed.gapBelow(100))
        val open = opened(62..99)
        assertEquals(100, open.lines.last().newNumber)
        assertNull(open.gapBelow(100))
        val three = ParsedDiff.parse("@@ -1,4 +1,4 @@\n-a\n+b\n c\n d\n e", "ts")
        assertEquals(gap(DiffGap.Place.Below, null, 5), three.gapBelow(null))
    }

    @Test
    fun `another version of the file opens nothing`() {
        assertNull(expandDiff(diff, file.map { "$it!" }, listOf(1..5)))
        assertNull(expandDiff(diff, file.take(40), listOf(1..5)))
    }
}
