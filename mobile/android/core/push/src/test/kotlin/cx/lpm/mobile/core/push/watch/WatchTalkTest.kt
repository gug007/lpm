package cx.lpm.mobile.core.push.watch

import cx.lpm.mobile.core.model.TalkKind
import cx.lpm.mobile.core.model.TalkPlace
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkTab
import cx.lpm.mobile.core.watch.WatchOption
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A Talk plan as the watch shows it, and what a choice on the watch fills in. */
class WatchTalkTest {
    private val tabs = listOf(
        TalkTab(key = "api:t-1", project = "api", label = "Claude", agent = "claude"),
        TalkTab(key = "web:t-2", project = "web", label = "", agent = "codex")
    )
    private val wording = WatchTalkWording(emptyList(), emptyList(), tabs)

    private val agent = TalkPlan(
        project = "",
        place = TalkPlace.Here,
        agent = "claude",
        prompt = "Fix the flaky test",
        label = "Fix the flaky test"
    )

    @Test
    fun aNewAgentWithNoProjectAsksForOneLikeliestFirst() {
        val pick = WatchTalk.pick(agent, wording, listOf("web", "api"))!!

        assertEquals("Project", pick.title)
        assertEquals(listOf("web", "api"), pick.options.map { it.id })
        val steps = wording.steps(agent, 0)
        assertEquals("Which project?", steps.first().text)
        assertTrue(steps.first().missing)
        assertFalse(agent.canRun)

        val picked = WatchTalk.picked(agent, "api", wording, pick)!!
        assertEquals("api", picked.project)
        assertTrue(picked.canRun)
        assertNull(WatchTalk.pick(picked, wording, emptyList()))
    }

    @Test
    fun aMessageToNoKnownTabAsksWhichAgentAndTakesTheTabsProject() {
        val send = agent.copy(kind = TalkKind.Send, project = "", tab = "", agent = "")
        val pick = WatchTalk.pick(send, wording, emptyList())!!

        assertEquals("Agent", pick.title)
        assertEquals(
            listOf(WatchOption("api:t-1", "api · Claude"), WatchOption("web:t-2", "web · codex")),
            pick.options
        )
        assertEquals("Which agent?", wording.steps(send, 0).first().text)

        val picked = WatchTalk.picked(send, "web:t-2", wording, pick)!!
        assertEquals("web:t-2", picked.tab)
        assertEquals("web", picked.project)
        assertEquals("codex", picked.agent)
        assertEquals("Send to web · codex", wording.steps(picked, 0).first().text)
    }

    @Test
    fun aChoiceTheWatchWasntOfferedChangesNothing() {
        val pick = WatchTalk.pick(agent, wording, listOf("api"))
        assertNull(WatchTalk.picked(agent, "billing", wording, pick))
        assertNull(WatchTalk.picked(agent.copy(project = "api"), "api", wording, null))
    }
}
