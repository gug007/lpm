package cx.lpm.mobile.core.ui.diff

import org.junit.Assert.assertEquals
import org.junit.Test

class FirstChangedLineTest {
    private fun at(vararg lines: String) = firstChangedLine(lines.joinToString("\n"))

    @Test
    fun `it is where the first change is, added or taken out`() {
        assertEquals(81, at("@@ -79,4 +79,4 @@", " a", " b", "-old", "+new", " c"))
        assertEquals(81, at("@@ -79,2 +79,3 @@", " a", " b", "+new"))
        assertEquals(6, at("@@ -5,2 +5,3 @@", " a", "+b", " c", "@@ -90,1 +91,1 @@", "-x", "+y"))
    }

    @Test
    fun `it is the top for a new file, and where there are no numbers`() {
        assertEquals(0, at("@@ -0,0 +1,2 @@", "+a", "+b"))
        assertEquals(0, at("@@", "-a", "+b"))
        assertEquals(0, at(""))
    }
}
