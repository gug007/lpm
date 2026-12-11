package cx.lpm.mobile.core.ui

import cx.lpm.mobile.core.model.agentId
import cx.lpm.mobile.core.model.agentProviderLabel
import org.junit.Assert.assertEquals
import org.junit.Test

class AgentNamesTest {
    @Test
    fun `a row's agent is found by its label`() {
        val label = agentProviderLabel("claude_code_a")
        assertEquals("Claude", providerMeta(label).short)
        assertEquals(AgentMark.Claude, AgentMark.of(label))
        assertEquals("Gemini", providerMeta(agentProviderLabel("gemini_a")).short)
        assertEquals("Codex", providerMeta("codex").short)
        assertEquals("omp", agentId("omp"))
    }
}
