package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** iOS `ConversationPromptAheadTests`. */
class ConversationPromptAheadTest {
    private fun prompt(id: String) = ConversationItem(id, Kind.Prompt(id, 0))

    private fun answer(id: String) = ConversationItem(id, Kind.Text("Done."))

    private fun agent(state: AgentState, since: Long? = 1, until: Long? = null) = ProjectAgentRow(
        id = "claude",
        state = state,
        title = "Claude",
        provider = "claude",
        terminalId = null,
        since = since,
        until = until
    )

    @Test
    fun aPromptInBeforeTheStatusWaitsOnItsAnswerUntilTheStatusMoves() {
        val ahead = ConversationPromptAhead()
        val asked = agent(AgentState.NeedsYou)
        val items = listOf(prompt("p1"), answer("a1"))
        assertFalse(ahead.read(items, loaded = true, agent = asked))
        val sent = items + prompt("p2")
        assertTrue(ahead.read(sent, loaded = true, agent = asked))
        assertFalse(ahead.read(sent, loaded = true, agent = agent(AgentState.Working)))
        assertFalse(ahead.read(sent, loaded = true, agent = agent(AgentState.Done, until = 2)))
    }

    @Test
    fun leavesASlashCommandClaudeMayRunItself() {
        val ahead = ConversationPromptAhead()
        val idle = agent(AgentState.Done, until = 2)
        val items = listOf(prompt("p1"), answer("a1"))
        assertFalse(ahead.read(items, loaded = true, agent = idle))
        val command = ConversationItem("c1", Kind.Prompt("/effort low", 0))
        assertFalse(ahead.read(items + command, loaded = true, agent = idle))
        assertTrue(ahead.read(items + command + prompt("p2"), loaded = true, agent = idle))
    }

    @Test
    fun leavesThePromptItOpenedOnAndAnAgentWithNoStatus() {
        val opened = ConversationPromptAhead()
        val unanswered = listOf(prompt("p1"), answer("a1"), prompt("p2"))
        assertFalse(
            opened.read(unanswered, loaded = true, agent = agent(AgentState.Done, until = 2))
        )
        assertFalse(
            opened.read(unanswered, loaded = true, agent = agent(AgentState.Done, until = 2))
        )

        val unknown = ConversationPromptAhead()
        assertFalse(unknown.read(listOf(prompt("p1"), answer("a1")), loaded = true, agent = null))
        assertFalse(
            unknown.read(
                listOf(prompt("p1"), answer("a1"), prompt("p2")),
                loaded = true,
                agent = null
            )
        )
    }

    @Test
    fun theFirstPromptOfAnEmptyConversationCounts() {
        val ahead = ConversationPromptAhead()
        assertFalse(
            ahead.read(emptyList(), loaded = false, agent = agent(AgentState.Done, until = 2))
        )
        assertFalse(
            ahead.read(emptyList(), loaded = true, agent = agent(AgentState.Done, until = 2))
        )
        assertTrue(
            ahead.read(
                listOf(prompt("p1")),
                loaded = true,
                agent = agent(AgentState.Done, until = 2)
            )
        )
    }
}
