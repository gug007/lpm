package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.model.AgentLimit
import cx.lpm.mobile.core.model.AgentTabFacts
import cx.lpm.mobile.core.model.TerminalInfo

/** What [tabs] say of the agents on them: their fork numbers and the limits they stopped at. */
fun TerminalsStore.agentTabFacts(state: TerminalsState, tabs: List<TerminalInfo>): AgentTabFacts =
    AgentTabFacts(
        forks = tabs.mapNotNull { tab -> tab.fork?.let { tab.id to it } }.toMap(),
        limits = tabs.mapNotNull { tab ->
            AgentLimit.of(limitStop(state, tab))?.let { tab.id to it }
        }.toMap()
    )

/** [agentTabFacts] of every project whose tabs have loaded, by its name. */
fun TerminalsStore.agentTabFacts(state: TerminalsState): Map<String, AgentTabFacts> =
    state.terminals.mapValues { (_, tabs) -> agentTabFacts(state, tabs) }
