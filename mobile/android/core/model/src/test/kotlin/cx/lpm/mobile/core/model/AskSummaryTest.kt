package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationDiffRow.Change
import cx.lpm.mobile.core.model.ConversationDiffRow.Code
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's askSummary.test.ts, and what an answer looks like on the card. */
class AskSummaryTest {
    private fun summary(
        vararg details: String,
        question: String = "Do you want to proceed?",
        more: List<String> = emptyList(),
        remarks: List<String> = emptyList(),
        agent: String = "Claude"
    ) = AskSummary.of(
        agent,
        AgentDialog("d", question, details.toList(), emptyList(), more = more, remarks = remarks)
    )

    @Test
    fun `says a command is to run, what for, and the command alone`() {
        val claude = summary(
            "Bash command",
            "Clears the old build",
            "rm -rf dist",
            more = listOf("  && make")
        )
        assertEquals("Claude wants to run a command", claude.title)
        assertEquals("Clears the old build", claude.purpose)
        assertEquals("rm -rf dist\n  && make", claude.command)
        assertNull(claude.words)

        val codex = summary(
            "Environment: local",
            "Reason: Publish it?",
            "$ npm publish",
            question = "Would you like to run the following command?",
            agent = "Codex"
        )
        assertEquals("Codex wants to run a command", codex.title)
        assertEquals("Publish it?", codex.purpose)
        assertEquals("npm publish", codex.command)
        assertNull(summary("Bash command", "make train").purpose)
    }

    @Test
    fun `keeps where a command would run when that isn't the Mac`() {
        assertEquals(
            "Environment: staging\nPublish it?",
            summary("Environment: staging", "Reason: Publish it?", "$ npm publish").purpose
        )
    }

    @Test
    fun `keeps a question that asks more than a yes`() {
        val question = "Allow this command to use the network?"
        val asked = summary("Bash command", "curl example.com", question = question)
        assertEquals(question, asked.title)
        assertEquals("curl example.com", asked.command)
    }

    @Test
    fun `parts what the agent says about a command from the command`() {
        val asked = summary(
            "Bash command",
            "npm run dev",
            "It can't be",
            "checked",
            remarks = listOf("It can't be checked")
        )
        assertEquals("npm run dev", asked.command)
        assertEquals(listOf("It can't be checked"), asked.remarks)
        val apart = summary("Bash command", "npm run dev", remarks = listOf("Elsewhere"))
        assertEquals(emptyList<String>(), apart.remarks)
    }

    @Test
    fun `names the file an edit changes and how much`() {
        val asked = summary(
            "Edit file",
            "qa/lib/",
            "painted.js",
            "1 -const t = Date.now();",
            "1 +const t = performance.now();",
            "2 +await painted;",
            "9   }",
            "It is hot",
            question = "Do you want to make this edit to painted.js?"
        )
        assertEquals("Claude wants to edit painted.js", asked.title)
        assertEquals("qa/lib/painted.js", asked.path)
        assertEquals(2 to 1, asked.counts)
        assertEquals(listOf("It is hot"), asked.remarks)
        val code = asked.code!!
        assertEquals(
            listOf(
                Code(Change.Del, "const t = Date.now();", 1, null),
                Code(Change.Add, "const t = performance.now();", null, 1),
                Code(Change.Add, "await painted;", null, 2),
                ConversationDiffRow.Hunk(9, ""),
                Code(Change.Ctx, " }", null, 9)
            ),
            code.rows
        )
        assertTrue("the words that changed are marked", code.words.isNotEmpty())
    }

    @Test
    fun `says a new file is to write, with nothing to count`() {
        val asked = summary(
            "Create file",
            "notes.md",
            "1 # Notes",
            "2",
            "3 - one",
            question = "Do you want to create notes.md?"
        )
        assertEquals("Claude wants to write notes.md", asked.title)
        assertNull(asked.counts)
        assertTrue(asked.code!!.whole)
        assertEquals(Code(Change.Ctx, "- one", null, 3), asked.code.rows.last())
    }

    @Test
    fun `leaves any other question and its words as the screen has them`() {
        val trust = summary("/Users/dev/projects/acme", question = "Accessing workspace:")
        assertEquals("Accessing workspace:", trust.title)
        assertEquals("/Users/dev/projects/acme", trust.words)
        assertNull(summary(question = "Which color?").words)
    }

    @Test
    fun `fills only the plain answer Enter would pick`() {
        val yes = AgentDialogOption("1", "Yes", "", typed = false, selected = true)
        val no = AgentDialogOption("2", "No", "", typed = false)
        assertFalse(AgentDialog("d", "", emptyList(), listOf(yes, no)).listsOptions)
        assertTrue(yes.fills(listed = false))
        assertFalse(no.fills(listed = false))
        assertFalse("a ring, among answers that explain themselves", yes.fills(listed = true))
        assertFalse("a ticked box", yes.copy(checked = true).fills(listed = false))
        val chat = AgentDialogOption("3", "Chat about this", "", typed = true, chat = true)
        assertTrue(AgentDialog("d", "", emptyList(), listOf(no, chat)).listsOptions)
    }
}
