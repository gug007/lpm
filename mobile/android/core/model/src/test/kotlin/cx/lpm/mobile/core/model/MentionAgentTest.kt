package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class MentionAgentTest {
    private fun tab(id: String, label: String, cli: String) = TerminalInfo(
        id = id,
        label = label,
        project = "lpm",
        cols = 80,
        rows = 24,
        remote = false,
        pinned = false,
        emoji = "",
        cli = cli
    )

    @Test
    fun writesTheDesktopsTextForAPairedComputersTab() {
        val paired = tab("peer-0a1b2c3d-lpm-17", "fix \"login\"  now", "claude")
        val agents = MentionAgent.list(listOf(paired), own = "t1")
        assertEquals(
            "\"fix 'login' now\" (Claude Code agent in lpm tab lpm-17: " +
                "lpm status shows what it's doing, and lpm when-done lpm-17 " +
                "\"<prompt>\" sends you <prompt> once it finishes its turn)",
            agents.single().insert
        )
    }

    @Test
    fun offersTheOtherAgentTabsOnly() {
        val agents = MentionAgent.list(
            listOf(tab("t1", "me", "codex"), tab("t2", "builder", "codex"), tab("t3", "zsh", "")),
            own = "t1"
        )
        assertEquals(listOf("builder"), agents.map { it.name })
        assertEquals("Codex", agents.single().agent)
    }

    @Test
    fun carriesEachTabsAgentState() {
        fun row(terminal: String, state: AgentState, pause: AgentPause? = null) = ProjectAgentRow(
            id = "claude_code_$terminal",
            state = state,
            title = terminal,
            provider = "Claude Code",
            terminalId = terminal,
            since = null,
            until = null,
            pause = pause
        )
        val agents = MentionAgent.list(
            listOf(
                tab("t2", "builder", "claude"),
                tab("t3", "tester", "claude"),
                tab("t4", "reviewer", "codex")
            ),
            own = "t1",
            rows = mapOf(
                "t2" to row("t2", AgentState.NeedsYou),
                "t3" to
                    row(
                        "t3",
                        AgentState.Working,
                        AgentPause(since = 1L, shells = listOf("npm run dev"))
                    )
            )
        )
        assertEquals(listOf(AgentState.NeedsYou, AgentState.Working, null), agents.map { it.state })
        assertEquals(listOf(false, true, false), agents.map { it.paused })
    }
}
