package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TalkPlanChangeTest {
    private val agent = TalkPlan("glimpse", TalkPlace.Here, "claude", "Fix the tests", "")
    private val steps = TalkPlan(
        project = "",
        place = TalkPlace.Here,
        agent = "",
        prompt = "",
        label = "",
        kind = TalkKind.Steps,
        steps = listOf(TalkStep(TalkVerb.Restart, "storefront"), TalkStep(TalkVerb.Stop, "blog"))
    )
    private fun parts(vararg plans: TalkPlan) =
        TalkPlan("", TalkPlace.Here, "", "", "", kind = TalkKind.Parts, parts = plans.toList())

    @Test
    fun `a change names what it changed, in order`() {
        assertEquals(
            "Nothing changed",
            talkChangeSummary(agent, agent.copy(prompt = " Fix the tests\n"))
        )
        assertEquals("Changed the agent", talkChangeSummary(agent, agent.copy(agent = "codex")))
        assertEquals(
            "Changed where it runs and the name",
            talkChangeSummary(agent, agent.copy(place = TalkPlace.Worktree, label = "talk"))
        )
        assertEquals("Nothing changed", talkChangeSummary(agent, agent.copy(label = "  ")))
        assertEquals("Changed the prompt", talkChangeSummary(agent, agent.copy(prompt = "Fix it")))
        assertEquals(
            "Changed the project, the agent, the model, when and the prompt",
            talkChangeSummary(
                agent,
                agent.copy(
                    project = "blog",
                    agent = "codex",
                    effort = "high",
                    whenRun = TalkWhen.At,
                    at = 1,
                    prompt = "Fix it"
                )
            )
        )
        assertEquals("Changed the steps", talkChangeSummary(steps, steps.movingStep(0, 1)))
    }

    @Test
    fun `a change of kind is named as one`() {
        assertEquals("Changed the kind of plan", talkChangeSummary(agent, steps))
        assertEquals("Added to the plan", talkChangeSummary(agent, parts(agent, steps)))
    }

    @Test
    fun `plans of several compare part by part`() {
        val before = parts(steps, agent)
        assertEquals("Added to the plan", talkChangeSummary(before, parts(steps, agent, agent)))
        assertEquals(
            "Took part of the plan out",
            talkChangeSummary(parts(steps, agent, agent), before)
        )
        assertEquals("Nothing changed", talkChangeSummary(before, parts(steps, agent)))
        assertEquals(
            "Changed where it runs and the agent",
            talkChangeSummary(
                before,
                parts(steps, agent.copy(place = TalkPlace.Copy, agent = "codex"))
            )
        )
        assertEquals(
            "Changed where it runs, the name and the agent",
            talkChangeSummary(
                before,
                parts(
                    steps,
                    agent.copy(place = TalkPlace.Worktree, label = "badge", agent = "codex")
                )
            )
        )
        assertEquals(
            "Changed the project, where it runs, the name, the agent, the model, when, the steps " +
                "and the prompt",
            talkChangeSummary(before, parts(agent, agent))
        )
    }

    @Test
    fun `a dropped part leaves the plan of several, or the last part as the plan`() {
        val asks = agent.copy(project = "", candidates = listOf("blog", "api"))
        val (three, kept) = parts(steps, asks, agent).dropping(2)
        assertEquals(parts(steps, asks), three)
        assertNull(kept)
        val (one, candidates) = three.dropping(0)
        assertEquals(asks.copy(candidates = emptyList()), one)
        assertEquals(listOf("blog", "api"), candidates)
    }

    @Test
    fun `a part is edited where it stands`() {
        val plan = parts(steps, agent)
        assertEquals(
            parts(steps, agent.copy(label = "x")),
            plan.editing(1) {
                it.copy(label = "x")
            }
        )
        assertEquals(plan, plan.editing(5) { it.copy(label = "x") })
        assertEquals(agent.copy(label = "x"), agent.editing(null) { it.copy(label = "x") })
        assertEquals(agent, plan.part(1))
        assertEquals(
            parts(steps, agent.copy(prompt = "a")),
            parts(steps, agent.copy(prompt = " a \n")).trimmed()
        )
    }

    @Test
    fun `steps move, are added and pick their services`() {
        assertEquals(listOf("blog", "storefront"), steps.movingStep(0, 1).steps.map { it.project })
        assertEquals(steps, steps.movingStep(1, 2))
        assertEquals(TalkStep(TalkVerb.Start, "storefront"), steps.addingStep().steps.last())
        val all = listOf("web", "api", "worker")
        val step = TalkStep(TalkVerb.Start, "storefront")
        val web = step.togglingService("web", all)
        assertEquals(listOf("web"), web.services)
        assertEquals(listOf("web", "worker"), web.togglingService("worker", all).services)
        assertEquals(
            emptyList<String>(),
            web.togglingService("worker", all).togglingService("api", all).services
        )
        assertEquals(emptyList<String>(), web.togglingService("web", all).services)
    }

    @Test
    fun `another agent keeps the model and level it offers`() {
        val efforts = listOf(
            AgentEffortOption("", "Default"),
            AgentEffortOption("high", "High"),
            AgentEffortOption("max", "Max")
        )
        val options = listOf(
            AgentOption("claude", "Claude Code", listOf(AgentModelOption("opus", "Opus", efforts))),
            AgentOption(
                "codex",
                "Codex",
                listOf(
                    AgentModelOption("opus", "Opus", efforts.take(2)),
                    AgentModelOption("gpt", "GPT", emptyList())
                )
            ),
            AgentOption("gemini", "Gemini", emptyList())
        )
        val plan = agent.copy(model = "opus", effort = "max")
        assertEquals(plan.copy(agent = "codex", effort = ""), plan.withAgent("codex", options))
        assertEquals(
            plan.copy(agent = "codex", effort = "high"),
            plan.copy(effort = "high").withAgent("codex", options)
        )
        assertEquals(
            plan.copy(agent = "gemini", model = "", effort = ""),
            plan.withAgent("gemini", options)
        )
        val codex = plan.copy(agent = "codex", effort = "high")
        assertEquals(codex.copy(model = "gpt", effort = ""), codex.withModel("gpt", options))
        assertEquals(codex, codex.withModel("opus", options))
    }
}
