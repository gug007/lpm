package cx.lpm.mobile.core.ui.diff

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Hide Whitespace: lines that only moved sideways show as unchanged. */
class DiffWhitespaceTest {
    private val reindented = """
        diff --git a/a.ts b/a.ts
        --- a/a.ts
        +++ b/a.ts
        @@ -1,4 +1,5 @@
         if (paid) {
        -ship()
        -bill()
        +  ship()
        +  log()
        +  bill()
         }
        @@ -20,3 +21,3 @@ function done() {
         a
        -b
        +\tb
         c
        @@ -40,2 +41,2 @@
        -old
        +new
         z
    """.trimIndent().replace("\\t", "\t")

    private fun hunks(parsed: ParsedDiff) = parsed.blocks.filter { it.kind == DiffBlockKind.Hunk }

    @Test
    fun `only real changes stay`() {
        val quiet = checkNotNull(hideWhitespace(reindented))
        assertEquals(
            listOf(
                " if (paid) {",
                "   ship()",
                "+  log()",
                "   bill()",
                " }",
                "-old",
                "+new",
                " z"
            ),
            quiet.lines().dropWhile { !it.startsWith("@@") }.filterNot { it.startsWith("@@") }
        )
        val parsed = ParsedDiff.parse(quiet, "")
        // The hunk that's gone is part of the gap between its neighbors.
        assertEquals(
            listOf(DiffGap(DiffGap.Place.Between, 35, 5)),
            hunks(parsed).mapNotNull { it.gap }
        )
        assertEquals(41, parsed.lines.last().oldNumber)
        assertEquals(42, parsed.lines.last().newNumber)
    }

    @Test
    fun `a diff without them is left alone`() {
        assertNull(hideWhitespace("@@ -1,2 +1,2 @@\n-a\n+b\n c"))
        assertNull(hideWhitespace("@@ -0,0 +1,2 @@\n+a\n+ a"))
        assertNull(hideWhitespace(""))
    }

    @Test
    fun `one with nothing else has no lines`() {
        val quiet = checkNotNull(hideWhitespace("@@ -1,2 +1,2 @@\n-a\n+ a\n c"))
        assertTrue(ParsedDiff.parse(quiet, "").blocks.isEmpty())
    }

    @Test
    fun `a hunk opened around stays`() {
        val quiet = checkNotNull(hideWhitespace(reindented, listOf(18..21)))
        assertEquals(3, quiet.lines().count { it.startsWith("@@") })
    }
}
