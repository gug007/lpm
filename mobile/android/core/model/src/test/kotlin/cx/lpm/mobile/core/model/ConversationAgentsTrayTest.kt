package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationTool.State
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's src/conversation/agentsTray.test.ts, on the phone's list of agents. */
class ConversationAgentsTrayTest {
    private val away = "in the background"

    private fun prompt(id: String) = ConversationItem(id, ConversationItem.Kind.Prompt("Go", 0))

    private fun agent(
        id: String,
        state: State = State.Done,
        note: String = "",
        run: ConversationAgentRun = ConversationAgentRun()
    ) = ConversationItem(
        id,
        ConversationItem.Kind.Tool(
            ConversationTool(
                "other",
                "Started agent",
                "Agent $id",
                false,
                "",
                null,
                null,
                note,
                state,
                agent = run
            )
        )
    )

    @Test
    fun `shows one in the background as running on its card until it's back, unless it failed`() {
        assertTrue(ConversationAgentsTray.working(agent("a", note = away).tool!!, live = false))
        assertFalse(
            ConversationAgentsTray.working(
                agent("a", State.Failed, note = away).tool!!,
                live = true
            )
        )
        assertFalse(ConversationAgentsTray.working(agent("a").tool!!, live = true))
    }

    @Test
    fun `a started agent's report follows what it was asked, unless its call answered`() {
        val task = ConversationPart("Task", ConversationPart.Style.Markdown, "List the exports")
        val report = ConversationPart("Report", ConversationPart.Style.Markdown, "4 exports")
        assertEquals(listOf(task, report), listOf(task).reporting("4 exports"))
        assertEquals(listOf(task), listOf(task).reporting(""))
        val output = ConversationPart("Output", ConversationPart.Style.Markdown, "Found 4")
        assertEquals(listOf(task, output), listOf(task, output).reporting("4 exports"))
    }

    @Test
    fun `counts one in the background until it's back and one in the foreground while live`() {
        assertTrue(ConversationAgentsTray.isOut(agent("a", note = away).tool!!, live = false))
        assertFalse(ConversationAgentsTray.isOut(agent("a").tool!!, live = true))
        assertTrue(ConversationAgentsTray.isOut(agent("a", State.Running).tool!!, live = true))
        assertFalse(ConversationAgentsTray.isOut(agent("a", State.Running).tool!!, live = false))
        val ended = agent("a", note = away, run = ConversationAgentRun(ended = true))
        assertFalse(ConversationAgentsTray.isOut(ended.tool!!, live = true))
    }

    @Test
    fun `lists every agent from the turn the earliest one out was sent in`() {
        assertEquals(
            emptyList<TrayAgent>(),
            ConversationAgentsTray.agents(listOf(prompt("p"), agent("a")), true)
        )
        val items = listOf(
            prompt("p0"),
            agent("old"),
            prompt("p1"),
            agent("a"),
            agent("b", note = away),
            prompt("p2"),
            agent("c", note = away),
            agent("d", State.Failed)
        )
        val listed = ConversationAgentsTray.agents(items, live = true)
        assertEquals(listOf("a", "b", "c", "d"), listed.map { it.id })
        assertEquals(
            listOf(
                TrayAgent.State.Back,
                TrayAgent.State.Working,
                TrayAgent.State.Working,
                TrayAgent.State.Failed
            ),
            listed.map { it.state }
        )
    }

    @Test
    fun `tells one cut off from one that's back`() {
        val left = agent("a", State.Running)
        val quiet = agent(
            "q",
            note = away,
            run = ConversationAgentRun(ended = true, quiet = true)
        )
        val finished = agent("f", note = away, run = ConversationAgentRun(ended = true))
        val over = agent("o", State.Running, run = ConversationAgentRun(ended = true))
        fun state(item: ConversationItem, live: Boolean) =
            ConversationAgentsTray.agent(item, live)?.state
        assertEquals(TrayAgent.State.Stopped, state(left, false))
        assertEquals(TrayAgent.State.Working, state(left, true))
        assertEquals(TrayAgent.State.Stopped, state(quiet, true))
        assertEquals(TrayAgent.State.Back, state(finished, true))
        assertEquals(TrayAgent.State.Back, state(over, true))
        assertEquals(State.Running, quiet.tool!!.agentState)
        assertEquals(
            listOf(false, false, false, true),
            listOf(left, quiet, finished, agent("b")).map {
                ConversationAgentsTray.hasReported(it.tool!!)
            }
        )
    }

    @Test
    fun `keeps the ones at work and the one open then fills with the ones back`() {
        val states = listOf("b", "b", "w", "b", "b", "w", "b")
        val agents = states.mapIndexed { i, s ->
            TrayAgent(
                "${i + 1}",
                agent("${i + 1}").tool!!,
                null,
                if (s == "w") TrayAgent.State.Working else TrayAgent.State.Back
            )
        }
        assertEquals(
            listOf("1", "2", "3", "6", "7"),
            ConversationAgentsTray.shown(agents, "7", false).map {
                it.id
            }
        )
        assertEquals(7, ConversationAgentsTray.shown(agents, null, true).size)
    }

    @Test
    fun `counts from the first agent sent`() {
        val agents = listOf(
            TrayAgent("a", agent("a").tool!!, null, TrayAgent.State.Working),
            TrayAgent("b", agent("b").tool!!, 2_000L, TrayAgent.State.Back),
            TrayAgent("c", agent("c").tool!!, 3_000L, TrayAgent.State.Working)
        )
        assertEquals(2_000L, ConversationAgentsTray.since(agents))
    }

    @Test
    fun `words a message for an agent`() {
        assertEquals(
            "Pass this message on to the \"Find callers\" agent with SendMessage, word for word:\n\nAlso tests",
            ConversationAgentsTray.forwarded("Find callers", "Also tests")
        )
    }

    @Test
    fun `asks once for a message passed on before`() {
        val written = "Also tests\n\nand docs"
        val before = ConversationAgentsTray.forwarded("Find \"all\" callers", written)
        assertEquals(written, ConversationAgentsTray.typed(before))
        assertEquals(
            ConversationAgentsTray.forwarded("Find callers", written),
            ConversationAgentsTray.forwarded("Find callers", before)
        )
        assertEquals(
            "Pass this message on to the team",
            ConversationAgentsTray.typed("Pass this message on to the team")
        )
    }

    @Test
    fun `names the kind most agents share`() {
        fun of(id: String, kind: String) = TrayAgent(
            id,
            agent(id, run = ConversationAgentRun(kind = kind)).tool!!,
            null,
            TrayAgent.State.Working
        )
        assertEquals(
            "Explore",
            ConversationAgentsTray.sharedKind(
                listOf(of("a", "Explore"), of("b", "general-purpose"), of("c", "Explore"))
            )
        )
        assertEquals(
            "general-purpose",
            ConversationAgentsTray.sharedKind(
                listOf(of("a", "general-purpose"), of("b", "Explore"))
            )
        )
        assertEquals(null, ConversationAgentsTray.sharedKind(listOf(of("a", ""))))
    }

    @Test
    fun `says what main is at`() {
        val agents = listOf(
            TrayAgent("a", agent("a").tool!!, null, TrayAgent.State.Working),
            TrayAgent("b", agent("b").tool!!, null, TrayAgent.State.Back)
        )
        assertEquals(
            "Waiting on 3 agents",
            ConversationAgentsTray.mainStep(agents, busy = true, activity = "Waiting on 3 agents")
        )
        assertEquals(
            "Working",
            ConversationAgentsTray.mainStep(agents, busy = true, activity = null)
        )
        assertEquals(
            "Waiting on 1 agent",
            ConversationAgentsTray.mainStep(agents, busy = false, activity = null)
        )
        assertEquals(
            "All agents are back",
            ConversationAgentsTray.mainStep(agents.drop(1), busy = false, activity = null)
        )
        assertEquals(
            "Waiting for your answer",
            ConversationAgentsTray.mainStep(
                agents,
                busy = true,
                activity = "Working",
                asking = true
            )
        )
    }

    @Test
    fun `a message for an agent that couldn't go comes back as it was written`() {
        val text = "Also check the tests folder\n\nand the \"docs\" one"
        assertEquals(
            text,
            ConversationAgentsTray.typed(ConversationAgentsTray.forwarded("Find callers", text))
        )
        assertEquals(text, ConversationAgentsTray.typed(text))
    }

    @Test
    fun `a workflow is out in the background with no chat of its own`() {
        val workflow = agent(
            "w",
            note = away,
            run = ConversationAgentRun(
                kind = ConversationAgentRun.WORKFLOW,
                now = "2 working · map-routes"
            )
        ).tool!!
        assertTrue(ConversationAgentsTray.isOut(workflow, live = false))
        assertFalse(workflow.agent!!.hasChat)
        assertTrue(agent("a").tool!!.agent!!.hasChat)
    }
}
