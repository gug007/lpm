package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The lines about a question where only a few fit: what's missing of them always shows. */
class AgentAskDetailsTest {
    @Test
    fun `how much is missing and what Allow picks are kept`() {
        val lines = listOf("Bash command", "rm -rf build", "… 3 more lines")
        assertEquals(
            AgentAskDetails(lines.take(2), listOf("… 3 more lines")),
            AgentAskDetails.of(lines)
        )
        val picks = "Allow picks “Yes, and don't ask again”"
        assertEquals(
            listOf("… 1 more line", picks),
            AgentAskDetails.of(listOf("npm test", "… 1 more line", picks)).kept
        )
        assertEquals(emptyList<String>(), AgentAskDetails.of(listOf("a", "b")).kept)
    }

    @Test
    fun `a line of the command that only sounds like it is about the question`() {
        val lines = listOf("echo … 3 more lines to go", "… 3 more lines below")
        assertEquals(lines, AgentAskDetails.of(lines).about)
    }

    @Test
    fun `what it's about gives way to what is kept`() {
        val long = "x".repeat(400)
        assertEquals(
            "x".repeat(300) + "…",
            AgentAskDetails.of(listOf(long, "… 3 more lines")).aboutText("\n", room = 300)
        )
        assertEquals(long, AgentAskDetails.of(listOf(long)).aboutText("\n", room = 300))
    }

    @Test
    fun `the lines left out are said as the Mac says them`() {
        assertNull(AgentAskDetails.leftOut(0))
        assertEquals("… 1 more line", AgentAskDetails.leftOut(1))
        assertEquals("… 12 more lines", AgentAskDetails.leftOut(12))
    }
}
