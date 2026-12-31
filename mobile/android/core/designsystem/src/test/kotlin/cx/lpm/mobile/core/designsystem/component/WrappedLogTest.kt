package cx.lpm.mobile.core.designsystem.component

import org.junit.Assert.assertEquals
import org.junit.Test

class WrappedLogTest {
    private val long = "x".repeat(40)

    @Test
    fun `the rest of a line is set in past its own start`() {
        assertEquals(2, logHang("abc"))
        assertEquals(5, logHang("   → abc"))
        assertEquals(6, logHang("\tabc"))
        assertEquals(10, logHang(" ".repeat(60) + "abc"))
    }

    @Test
    fun `lines that wrap to the same place are one text`() {
        assertEquals(listOf(LogRun("a\n\n  b", 2)), logRuns("a\n\n  b"))
        assertEquals(
            listOf(LogRun("$long\n b\n$long", 2), LogRun("   $long\nc", 5)),
            logRuns("$long\n b\n$long\n   $long\nc")
        )
        assertEquals(listOf(LogRun("a\n   $long", 5)), logRuns("a\n   $long"))
    }

    @Test
    fun `no text is taller than can be drawn, and no line is lost`() {
        val text = (1..250).joinToString("\n")
        val runs = logRuns(text)
        assertEquals(3, runs.size)
        assertEquals(text, runs.joinToString("\n") { it.text })
    }
}
