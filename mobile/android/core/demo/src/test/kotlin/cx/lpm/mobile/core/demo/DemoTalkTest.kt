package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The demo Mac's Talk: answers, plans of several, changes said to a plan, and focus. */
@OptIn(ExperimentalCoroutinesApi::class)
class DemoTalkTest {
    private val phone = listOf("send", "steps", "when", "parts", "answer", "model")

    private fun DemoHarness.plan(
        text: String,
        can: List<String> = phone,
        focus: Dict? = null,
        current: Dict? = null
    ): Dict = exchange(
        1.3,
        "talkPlan",
        "reqId" to "r",
        "text" to text,
        "can" to can,
        "focus" to focus,
        "current" to current
    ).single("talkPlan")

    @Test
    fun `a question is answered from what runs and the agents open`() = runTest {
        val demo = DemoHarness(this)
        val running = demo.plan("what's running?").sub("answer")
        assertEquals("1 running.", running.string("title"))
        assertEquals(listOf("storefront: web, api."), running.strings("lines"))
        assertEquals("1 running. storefront: web, api.", running.string("say"))

        val agents = demo.plan("Is the agent done").sub("answer")
        assertEquals("6 agent tabs open.", agents.string("title"))
        assertEquals(
            listOf(
                "Rate limiting · api-gateway",
                "Fix flaky snapshot test · design-system",
                "Dark theme tokens · design-system",
                "Dark mode for settings · mobile-app",
                "Remove unused deps · mobile-app",
                "Claude · storefront"
            ),
            agents.strings("lines")
        )

        val asked = demo.plan("restart the api in storefront?")
        assertTrue(asked.containsKey("answer"))
        val older = demo.plan("what's running?", can = listOf("send", "steps", "when"))
        assertNull(older["answer"])
        assertEquals("agent", older.sub("plan").string("kind"))
    }

    @Test
    fun `a sentence of several becomes a plan of several`() = runTest {
        val demo = DemoHarness(this)
        val reply = demo.plan(
            "restart storefront, then fix the tests with codex and then stop worker in storefront"
        )
        val plan = reply.sub("plan")
        assertEquals("parts", plan.string("kind"))
        assertEquals(emptyList<String>(), reply.strings("candidates"))
        val parts = plan.dictList("parts")
        assertEquals(listOf("steps", "agent", "steps"), parts.map { it.string("kind") })
        assertEquals(listOf("storefront", "api-gateway"), parts[1].strings("candidates"))
        assertEquals("codex", parts[1].string("agent"))
        assertEquals(emptyList<String>(), parts[0].strings("candidates"))

        val one = demo.plan("restart storefront then fix it", can = listOf("send", "steps", "when"))
        assertEquals("steps", one.sub("plan").string("kind"))

        val failed = demo.plan("restart storefront then delete blog")
        assertEquals(false, failed["ok"])
        assertEquals("A plan can't delete projects.", failed.string("error"))
    }

    @Test
    fun `a change moves where it runs or its agent and keeps the rest`() = runTest {
        val demo = DemoHarness(this)
        val shown = demo.plan("fix the cart badge in storefront").sub("plan") +
            mapOf("model" to "opus", "effort" to "high")
        val codex = demo.plan("use codex in a worktree", current = shown)
        val changed = codex.sub("plan")
        assertEquals("worktree", changed.string("where"))
        assertEquals("talk", changed.string("label"))
        assertEquals("codex", changed.string("agent"))
        assertFalse(changed.containsKey("model"))
        assertEquals("storefront", changed.string("project"))
        assertEquals(emptyList<String>(), codex.strings("candidates"))

        val here = demo.plan("run it here", current = changed).sub("plan")
        assertEquals("here", here.string("where"))
        assertEquals("", here.string("label"))
        assertEquals("codex", here.string("agent"))

        val missed = demo.plan("make it faster", current = changed)
        assertEquals(false, missed["ok"])
        assertEquals("I didn't catch what to change.", missed.string("error"))
        assertEquals(false, missed["unsupported"])

        val several = demo.plan("restart storefront then fix the tests").sub("plan")
        val copied = demo.plan(
            "in a copy with gemini",
            current = several
        ).sub("plan").dictList("parts")
        assertEquals("here", copied[0].string("where"))
        assertEquals("", copied[0].string("agent"))
        assertEquals("copy", copied[1].string("where"))
        assertEquals("gemini", copied[1].string("agent"))
    }

    @Test
    fun `here means the project the phone has open`() = runTest {
        val demo = DemoHarness(this)
        val focus = mapOf("project" to "blog", "tab" to "")
        val reply = demo.plan("fix the typos here", focus = focus)
        assertEquals("blog", reply.sub("plan").string("project"))
        assertEquals(emptyList<String>(), reply.strings("candidates"))
        assertEquals(
            "",
            demo.plan("fix the typos there", focus = focus).sub("plan").string("project")
        )
        assertEquals(
            "storefront",
            demo.plan(
                "fix the typos in storefront here",
                focus = focus
            ).sub("plan").string("project")
        )
        assertEquals(
            "",
            demo.plan(
                "fix this project",
                focus = mapOf("project" to "nope")
            ).sub("plan").string("project")
        )
    }

    @Test
    fun `a plan of several runs each part, or none when one is refused`() = runTest {
        val demo = DemoHarness(this)
        val agent = mapOf(
            "kind" to "agent", "project" to "blog", "where" to "here", "agent" to "claude",
            "prompt" to "Fix it", "label" to "", "tab" to "", "when" to "now", "at" to 0,
            "repeat" to ""
        )
        val steps = mapOf(
            "kind" to "steps",
            "where" to "here",
            "steps" to
                listOf(
                    mapOf("do" to "stop", "project" to "storefront", "services" to listOf("web"))
                )
        )
        val refused = demo.exchange(
            0.1,
            "talkRun",
            "reqId" to "r1",
            "plan" to
                mapOf("kind" to "parts", "parts" to listOf(steps, agent + ("project" to "nope")))
        ).single("talkRun")
        assertEquals(false, refused["ok"])
        assertEquals("That project isn't available.", refused.string("error"))

        val ran = demo.exchange(
            3.0,
            "talkRun",
            "reqId" to "r2",
            "plan" to mapOf("kind" to "parts", "parts" to listOf(steps, agent))
        )
        assertEquals(true, ran.single("talkRun")["ok"])
        assertTrue(ran.any { it.t == "terminals" && it.frame.string("project") == "blog" })
        assertTrue(ran.any { it.t == "status" || it.t == "projects-changed" || it.t == "project" })
    }
}
