package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class ConversationReadsStartTest {
    private val loaded = ConversationUiState(loaded = true)

    private fun row(state: AgentState) =
        ProjectAgentRow("t-1", state, "Claude", "claude", "t-1", since = null, until = null)

    @Test
    fun `the screen is read while the agent is neither at work nor waiting`() {
        val reads = AgentState.entries.filter { loaded.copy(agent = row(it)).readsStart }
        assertEquals(listOf(AgentState.Error, AgentState.Done, AgentState.Idle), reads)
        assertEquals(true, loaded.readsStart)
    }

    @Test
    fun `nothing is read before the conversation is in`() {
        assertFalse(ConversationUiState().readsStart)
        assertFalse(loaded.copy(error = "Couldn't load").readsStart)
    }
}
