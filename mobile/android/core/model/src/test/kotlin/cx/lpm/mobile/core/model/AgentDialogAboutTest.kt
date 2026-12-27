package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's agentDialogAbout.test.ts. */
class AgentDialogAboutTest {
    private fun about(details: List<String>, more: List<String> = emptyList()) =
        AgentDialog("d", "", details, emptyList(), more = more).about

    @Test
    fun `Claude Code's command is told from its title and description`() {
        assertEquals(
            AgentDialogAbout(
                listOf("Clears the old build"),
                listOf("rm -rf dist", "  && git push -f")
            ),
            about(
                listOf("Bash command", "Clears the old build", "rm -rf dist"),
                listOf("  && git push -f")
            )
        )
        assertEquals(
            AgentDialogAbout(emptyList(), listOf("make train")),
            about(listOf("Bash command", "make train"))
        )
    }

    @Test
    fun `Codex's command is told from its reason`() {
        assertEquals(
            AgentDialogAbout(
                listOf("Environment: local", "Reason: Publish it?"),
                listOf("$ npm publish", "--tag next")
            ),
            about(
                listOf("Environment: local", "Reason: Publish it?", "$ npm publish"),
                listOf("--tag next")
            )
        )
    }

    @Test
    fun `a command's purpose shows only when the agent gives one`() {
        fun purpose(vararg details: String) =
            AgentDialog("d", "", details.toList(), emptyList()).commandPurpose
        assertEquals(
            "Clears the old build",
            purpose("Bash command", "Clears the old build", "rm -rf dist")
        )
        assertNull(purpose("Bash command", "make train"))
        assertEquals(
            "Publish it?",
            purpose("Environment: local", "Reason: Publish it?", "$ npm publish")
        )
        assertNull(purpose("Environment: local", "$ npm publish"))
        assertNull(purpose("Fetch", "Claude wants to fetch content from example.com"))
    }

    @Test
    fun `anything else is what it's about`() {
        assertEquals(
            AgentDialogAbout(emptyList(), listOf("Create file", "notes.md")),
            about(listOf("Create file", "notes.md"))
        )
        assertEquals(AgentDialogAbout(emptyList(), emptyList()), about(emptyList()))
    }
}
