package cx.lpm.mobile.feature.terminal.composer

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ComposerShellTest {
    private fun state(
        cli: String = "claude",
        tools: Boolean = true,
        answer: AnswerKind? = null,
        transforming: Boolean = false
    ) = ComposerUiState(
        composer = ComposerState(transforming = transforming),
        terminalTools = tools,
        terminalCli = cli,
        answer = ComposerAnswer(
            answer?.let { mapOf(it to AnswerOffer(null)) }.orEmpty(),
            answer
        )
    )

    @Test
    fun `the four shell agents run a message that starts with a bang`() {
        for (agent in listOf("claude", "codex", "gemini", "opencode")) {
            assertTrue(agent, ComposerShell.runsAsShell(agent, "!git status"))
            assertTrue(agent, ComposerShell.runsAsShell(agent, "!"))
        }
    }

    @Test
    fun `only the first character counts, untrimmed`() {
        assertFalse(ComposerShell.runsAsShell("claude", " !ls"))
        assertFalse(ComposerShell.runsAsShell("claude", "run !ls"))
        assertFalse(ComposerShell.runsAsShell("claude", ""))
    }

    @Test
    fun `a shell or another agent runs it as typed`() {
        assertFalse(ComposerShell.runsAsShell("", "!ls"))
        assertFalse(ComposerShell.runsAsShell("cursor", "!ls"))
    }

    @Test
    fun `the composer says so only for a plain message to the agent`() {
        assertTrue(state().runsAsShell("!ls"))
        assertFalse("a reply box", state(tools = false).runsAsShell("!ls"))
        assertFalse("an image is asked for", state(answer = AnswerKind.Image).runsAsShell("!ls"))
        assertFalse("while it's rewritten", state(transforming = true).runsAsShell("!ls"))
        assertFalse(state(cli = "").runsAsShell("!ls"))
    }
}
