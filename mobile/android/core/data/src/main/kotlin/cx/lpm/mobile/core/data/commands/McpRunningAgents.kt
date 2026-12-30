package cx.lpm.mobile.core.data.commands

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.restartAgent
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.busyAgents

// Which running agents a change to a server reaches, and what restarts them so they pick
// it up (iOS McpRestart.swift, the desktop's mcpRestart.ts).

/** An agent running in a tab of the Mac. */
data class McpRunningAgent(
    val project: String,
    val terminal: String,
    val agent: McpAgent,
    /** On a task, or stopped on a question. */
    val midTurn: Boolean
)

/**
 * Reads the tabs a server's change may reach: [project]'s, and those of every project with
 * an agent.
 */
internal fun McpServersStore.loadAgents(project: String) {
    val terminals = session.store<TerminalsStore>()
    val busy = session.store<ProjectsStore>().state.value.projects
        .filter { it.hasAgentStatus }
        .map { it.name }
    (listOf(project).filter { it.isNotEmpty() } + busy).distinct().forEach(terminals::loadTerminals)
}

/** The agents of these kinds running in [project], or [everywhere] on the Mac. */
fun McpServersStore.runningAgents(
    project: String,
    agents: List<McpAgent>,
    everywhere: Boolean
): List<McpRunningAgent> {
    val tabs = session.store<TerminalsStore>().state.value.terminals
    return session.store<ProjectsStore>().state.value.projects
        .filter { if (everywhere) !it.isRemote else it.name == project }
        .flatMap { p ->
            tabs[p.name].orEmpty().mapNotNull { tab ->
                val agent = McpAgent.of(tab.cli)?.takeIf { tab.agentRunning && it in agents }
                agent?.let { McpRunningAgent(p.name, tab.id, it, p.busyAgents(tab.id) > 0) }
            }
        }
}

/** Null from a Mac on an older lpm, which restarts only a tab that ended. */
fun McpServersStore.restart(agents: List<McpRunningAgent>): (() -> Unit)? {
    val client = session.client
        ?.takeIf { LpmClient.RESTART_AGENT_FEATURE in it.hostFeatures }
        ?: return null
    return { agents.forEach { client.restartAgent(it.project, it.terminal) } }
}
