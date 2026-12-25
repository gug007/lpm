package cx.lpm.mobile.core.ui

import androidx.compose.ui.graphics.Color
import cx.lpm.mobile.core.designsystem.theme.LightLpmColors
import org.junit.Assert.assertEquals
import org.junit.Test

/** A run's output, its colors drawn rather than printed as codes. */
class AnsiTextTest {
    private fun drawn(text: String) = ansiText(text, LightLpmColors)

    @Test
    fun `no codes are left in the text`() {
        assertEquals(
            "2 failed, 3 passed\nDone",
            drawn("\u001B[2K\u001B[31m2 failed\u001B[0m, 3 passed\r\nDone").text
        )
        assertEquals("ok warm", drawn("\u001B]0;title\u0007ok \u001B[38;5;208mwarm\u001B[m").text)
        assertEquals("plain [31m text", drawn("plain [31m text").text)
    }

    @Test
    fun `a color ends where it is reset, or with its line`() {
        val out = drawn("a \u001B[1;32mpass\u001B[0m b\n\u001B[31mred\nnext")
        val colors = out.spanStyles
            .filter { it.item.color != Color.Unspecified }
            .map { out.text.substring(it.start, it.end) to it.item.color }
        assertEquals(listOf("pass" to LightLpmColors.green, "red" to LightLpmColors.red), colors)
    }
}
