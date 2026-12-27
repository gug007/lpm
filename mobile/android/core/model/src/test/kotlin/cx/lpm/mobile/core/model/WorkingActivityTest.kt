package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's src/conversation/activity.test.ts, on the phone's Working line. */
class WorkingActivityTest {
    private fun tool(
        id: String,
        what: String = "run",
        verb: String = "Ran",
        subject: String = "",
        code: Boolean = false,
        state: ConversationTool.State = ConversationTool.State.Done
    ) = ConversationItem(
        id,
        ConversationItem.Kind.Tool(
            ConversationTool(what, verb, subject, code, "", null, null, "", state)
        )
    )

    private val prompt = ConversationItem("p", ConversationItem.Kind.Prompt("Fix the test", 0))
    private val running = ConversationTool.State.Running

    @Test
    fun `waits on the agents Claude sent off while they work`() {
        fun agent(id: String, subject: String) = ConversationItem(
            id,
            ConversationItem.Kind.Tool(
                ConversationTool(
                    "other",
                    "Running",
                    subject,
                    false,
                    "",
                    null,
                    null,
                    "",
                    running,
                    agent = ConversationAgentRun()
                )
            )
        )
        assertEquals(
            WorkingActivity("Waiting", "on Find callers"),
            WorkingActivity.of(listOf(prompt, agent("a", "Find callers")))
        )
        assertEquals(
            WorkingActivity("Waiting", "on 2 agents"),
            WorkingActivity.of(listOf(prompt, agent("a", "Find callers"), agent("b", "Check docs")))
        )
    }

    @Test
    fun `names the newest call still running`() {
        val items = listOf(
            prompt,
            tool("a", what = "read", verb = "Read", subject = "a.ts", code = true),
            tool("b", verb = "Running", subject = "npm test", code = true, state = running),
            ConversationItem("t", ConversationItem.Kind.Text("Running the tests."))
        )
        assertEquals(
            WorkingActivity("Running", "npm test", true, command = true),
            WorkingActivity.of(items)
        )
        val reading = listOf(prompt, tool("a", what = "read", verb = "Reading", state = running))
        assertEquals(false, WorkingActivity.of(reading)?.command)
    }

    @Test
    fun `is thinking while the newest entry is a thought`() {
        val items = listOf(
            prompt,
            tool("b", verb = "Running", state = running),
            tool("c", what = "think", verb = "Thought")
        )
        assertEquals(WorkingActivity("Thinking"), WorkingActivity.of(items))
    }

    @Test
    fun `counts what the live turn has written so far, from the entry that opened it`() {
        fun opened(id: String, written: Long) = ConversationItem(
            id,
            ConversationItem.Kind.Prompt("Fix it", 0),
            turn = ConversationTurnStats(tokens = UsageTokens(0, 0, 0, 0, 0, written, 0, written))
        )
        assertEquals(
            7140L,
            WorkingActivity.tokens(
                listOf(opened("p0", 900), tool("a"), opened("p1", 7140), tool("b", state = running))
            )
        )
        assertNull(WorkingActivity.tokens(listOf(opened("p0", 900), tool("a"), prompt)))
        assertNull(WorkingActivity.tokens(listOf(tool("a"))))
    }

    @Test
    fun `says nothing when no call of this turn is running`() {
        assertNull(
            WorkingActivity.of(
                listOf(tool("x", verb = "Running", state = running), prompt, tool("a"))
            )
        )
        assertNull(WorkingActivity.of(emptyList()))
    }
}
