package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AgentSwitcherTest {
    private fun row(id: String, state: AgentState, tab: String?, seenAt: Long? = null) =
        ProjectAgentRow(
            id = id,
            state = state,
            title = id,
            provider = "Claude Code",
            terminalId = tab,
            since = 1,
            until = null,
            seenAt = seenAt
        )

    private val listed = listOf(
        SwitchListed(
            "storefront",
            "storefront",
            listOf(row("claude", AgentState.Done, "t1"), row("codex", AgentState.NeedsYou, "t2"))
        ),
        SwitchListed(
            "api",
            "API",
            listOf(
                row("gemini", AgentState.Working, "t3"),
                row("untabbed", AgentState.NeedsYou, null),
                row("old", AgentState.Done, "t4", seenAt = 5),
                row("broke", AgentState.Error, "t5")
            )
        )
    )

    @Test
    fun groupsPutWhatNeedsYouFirstAndLeaveOutAgentsWithNoTab() {
        val groups = agentSwitchGroups(listed)
        assertEquals(listOf("Needs you", "Problem", "Working", "Done"), groups.map { it.title })
        assertEquals(
            listOf(listOf("codex"), listOf("broke"), listOf("gemini"), listOf("claude", "old")),
            groups.map { group -> group.agents.map { it.row.id } }
        )
        assertEquals("storefront", groups.flatMap { it.agents }.first().projectLabel)
    }

    @Test
    fun aSeenAgentListsUnderItsStateAndIdleOnesUnderDone() {
        val groups = agentSwitchGroups(
            listOf(
                SwitchListed(
                    "p",
                    "p",
                    listOf(
                        row("seen", AgentState.Error, "t", seenAt = 3),
                        row("quiet", AgentState.Idle, "u")
                    )
                )
            )
        )
        assertEquals(listOf("Problem", "Done"), groups.map { it.title })
    }

    @Test
    fun stepGoesRoundTheMenuOrder() {
        val groups = agentSwitchGroups(listed)
        assertEquals("t5", stepAgent(groups, "storefront", "t2", 1)?.terminalId)
        assertEquals("t4", stepAgent(groups, "storefront", "t2", -1)?.terminalId)
        assertEquals("t2", stepAgent(groups, "api", "t4", 1)?.terminalId)
    }

    @Test
    fun stepFromATabTheMenuDoesNotListStartsAtAnEnd() {
        val groups = agentSwitchGroups(listed)
        assertEquals("t2", stepAgent(groups, "storefront", "shell", 1)?.terminalId)
        assertEquals("t4", stepAgent(groups, "storefront", "shell", -1)?.terminalId)
    }

    @Test
    fun stepWithOnlyTheTabOnScreenGoesNowhere() {
        val groups = agentSwitchGroups(
            listOf(SwitchListed("p", "p", listOf(row("a", AgentState.Working, "t"))))
        )
        assertNull(stepAgent(groups, "p", "t", 1))
    }

    @Test
    fun detailNamesTheProjectAndHowLong() {
        val agent = SwitchableAgent(
            "api",
            "API",
            "t",
            ProjectAgentRow(
                id = "a",
                state = AgentState.NeedsYou,
                title = "a",
                provider = "",
                terminalId = "t",
                since = 0,
                until = null
            )
        )
        assertEquals("API · 22s", agent.detail(22_000))
    }
}
