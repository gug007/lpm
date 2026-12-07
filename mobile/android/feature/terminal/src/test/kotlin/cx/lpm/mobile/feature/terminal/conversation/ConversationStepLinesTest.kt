package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationStep
import cx.lpm.mobile.core.model.ConversationStepLine
import cx.lpm.mobile.core.model.ConversationTool
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's conversation/stepLines.test.ts. */
class ConversationStepLinesTest {
    private fun tool(
        id: String,
        what: String = "run",
        thinking: String = ""
    ): ConversationStep.Call {
        val tool = ConversationTool(
            what = what,
            verb = if (what == "think") "Thought for 24s" else "Ran",
            subject = "",
            code = false,
            path = "",
            added = null,
            removed = null,
            note = "",
            state = ConversationTool.State.Done,
            thinking = thinking
        )
        return ConversationStep.Call(ConversationItem(id, Kind.Tool(tool)), tool)
    }

    private fun commands(id: String) =
        ConversationStep.Commands(listOf(tool("${id}a").item, tool("${id}b").item))

    private fun shape(vararg steps: ConversationStep) =
        stepLines(steps.toList()).map { it.step.id to it.thought?.id }

    @Test
    fun `puts a thought on the line of the step it led to`() {
        assertEquals(listOf("commands:ca" to "t"), shape(tool("t", "think"), commands("c")))
    }

    @Test
    fun `puts a thought that ends the run on the step before it`() {
        assertEquals(listOf("r" to "t"), shape(tool("r"), tool("t", "think")))
    }

    @Test
    fun `keeps a thought with words on its own line, for its first sentence`() {
        assertEquals(
            listOf("t" to null, "commands:ca" to null),
            shape(tool("t", "think", "Check the queue first."), commands("c"))
        )
    }

    @Test
    fun `a thought's gist is its title or first sentence`() {
        assertEquals(
            "The refresh() call races the logout",
            thoughtGist("The `refresh()` call races the **logout**. So I should lock it.")
        )
        assertEquals(
            "Investigating the token race",
            thoughtGist("**Investigating the token race**\n\nI'm looking at session.ts.")
        )
        assertTrue(thoughtGist("word ".repeat(60) + "end.")!!.endsWith("word…"))
        assertNull(thoughtGist("  \n\n "))
    }

    @Test
    fun `keeps a thought alone on its line when there's no step to join`() {
        assertEquals(listOf("t" to null), shape(tool("t", "think")))
    }

    @Test
    fun `gives a step one thought at most`() {
        assertEquals(
            listOf("r" to "a", "b" to null),
            shape(tool("a", "think"), tool("r"), tool("b", "think"))
        )
        assertEquals(
            listOf("a" to null, "r" to "b"),
            shape(tool("a", "think"), tool("b", "think"), tool("r"))
        )
    }

    @Test
    fun `leaves steps without thoughts as they are`() {
        assertEquals(
            listOf("r" to null, "commands:ca" to null),
            shape(tool("r"), commands("c"))
        )
    }

    @Test
    fun `reads the time off a thought's verb`() {
        assertEquals("24s", ConversationStepLine.thoughtTime("Thought for 24s"))
        assertEquals("2m 6s", ConversationStepLine.thoughtTime("Thought for 2m 6s"))
        assertNull(ConversationStepLine.thoughtTime("Thought"))
    }

    private val words = ConversationRow.Entry(
        ConversationItem("w", Kind.Text("Checking the build."))
    )
    private val steps = ConversationRow.Steps(listOf(tool("r")))

    @Test
    fun `keeps steps right under the words that called them, in the compact chat only`() {
        assertTrue(ConversationStepLine.hugsWords(words, steps))
        assertTrue(
            ConversationStepLine.hugsWords(ConversationRow.Reply(words.item, emptyList()), steps)
        )
        assertEquals(2.dp, rowGapAbove(words, steps, compact = true))
        assertEquals(ROW_GAP, rowGapAbove(words, steps, compact = false))
    }

    @Test
    fun `leaves more room above the prompt that starts the next turn`() {
        val prompt = ConversationRow.Entry(ConversationItem("p", Kind.Prompt("Ship it", 0)))
        assertEquals(28.dp, rowGapAbove(words, prompt, compact = false))
        assertEquals(28.dp, rowGapAbove(words, prompt, compact = true))
        assertEquals(
            ROW_GAP,
            rowGapAbove(ConversationRow.Day(LocalDate.of(2026, 1, 2), "p"), prompt, compact = false)
        )
        assertEquals(ROW_GAP, rowGapAbove(null, prompt, compact = false))
    }

    @Test
    fun `spaces everything else as before`() {
        assertFalse(ConversationStepLine.hugsWords(steps, words))
        assertEquals(ROW_GAP, rowGapAbove(steps, words, compact = true))
        assertEquals(ROW_GAP, rowGapAbove(null, steps, compact = true))
    }
}
