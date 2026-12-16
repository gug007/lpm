package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

class AgentReplyTest {
    private fun row(state: AgentState, seenAt: Long? = null) = ProjectAgentRow(
        id = "claude_code_t1",
        state = state,
        title = "Dark mode",
        provider = "Claude",
        terminalId = "t1",
        since = 1_000,
        until = 5_000,
        seenAt = seenAt
    )

    @Test
    fun previewsTheClosingParagraphAsOneLine() {
        val text = "Settings follows the system.\n\n- **Appearance** row\n\n" +
            "```\ncode\n```\n\n| a | b |\n\n> Want me to add `it`\n  to onboarding?"
        assertEquals("Want me to add it to onboarding?", AgentReply.closingParagraph(text))
        assertNull(AgentReply.closingParagraph("```\nonly code\n```"))
        assertEquals(300, AgentReply.closingParagraph("x".repeat(500))?.length)
    }

    @Test
    fun previewSkipsACodeBlockWhole() {
        val run = "Run these two commands:\n\n```sh\nnpm ci\n\nnpm start\n```\n"
        assertEquals("Run these two commands:", AgentReply.closingParagraph(run))
        assertEquals(
            "Run this:",
            AgentReply.closingParagraph("Run this:\r\n```sh\r\nnpm ci\r\n```")
        )
        assertNull(AgentReply.closingParagraph("```sh\nnpm ci\n\nnpm start\n```"))
    }

    @Test
    fun previewSkipsACodeBlockHoldingFences() {
        val readme = "Here it is:\n\n````md\n# Shop\n\n```sh\nnpm ci\n```\n\nOpen port 5199.\n````"
        assertEquals("Here it is:", AgentReply.closingParagraph(readme))
    }

    @Test
    fun previewReadsLinksAsTheirWords() {
        val said = "See [the docs](https://lpm.cx/docs) and ![Cart page](shots/cart.png)."
        assertEquals("See the docs and Cart page.", AgentReply.closingParagraph(said))
    }

    @Test
    fun fallsBackToWhatTheTurnEndedOn() {
        assertEquals("Finished", AgentReply("p", row(AgentState.Done), null).preview)
        assertEquals("Stopped with a problem", AgentReply("p", row(AgentState.Error), null).preview)
    }

    @Test
    fun namesItsProjectByItsLabel() {
        assertEquals(
            "web-issue",
            AgentReply("web-ZsAPOC", row(AgentState.Done), null, "web-issue").projectTitle
        )
        assertEquals("web", AgentReply("web", row(AgentState.Done), null).projectTitle)
    }

    @Test
    fun isKnownByItsTabAndWhenItFinished() {
        val read = AgentReply("p", row(AgentState.Done, seenAt = 6_000), "Done.")
        assertFalse(read.unread)
        assertEquals(5_000, read.at)
        assertEquals("t1", read.terminal)
    }
}
