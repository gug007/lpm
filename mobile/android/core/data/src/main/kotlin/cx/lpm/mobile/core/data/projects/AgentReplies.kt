package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.markStatusSeen
import cx.lpm.mobile.core.data.mac.LastAnswer
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.terminals.AgentTabsStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import java.time.Clock
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map

/*
 * Replies (iOS `AgentReply.swift`): what each agent tab finished on, read or not,
 * built from the listed agents and the answers the phone kept.
 */

/**
 * This Mac's replies, newest first: one per agent tab whose turn finished, read or
 * not. A question waiting on you shows under its project instead. [titles] is each project's terminal id → its tab's name, [archives]
 * whether the Mac keeps seen agents, and [answers] the kept answers by terminal id.
 */
fun ProjectsState.agentReplies(
    now: Long,
    titles: Map<String, Map<String, String>>,
    archives: Boolean,
    answers: Map<String, LastAnswer>
): List<AgentReply> = projects.flatMap { project ->
    listedAgentRows(project, now, titles[project.name].orEmpty(), archives)
        .filter { it.terminalId != null && it.state.isFinished }
        .map { AgentReply(project.name, it, replyText(it, answers)) }
}.sortedWith(compareByDescending<AgentReply> { it.at }.thenBy { it.id })

/** [agentReplies] for this session's Mac, as its agents, tab names and kept answers change. */
fun MacSession.agentReplies(clock: Clock): Flow<List<AgentReply>> {
    val projects: ProjectsStore = store()
    val titles = store<TerminalsStore>().state.map { it.terminalTitles }.distinctUntilChanged()
    return combine(projects.state, titles, store<AgentTabsStore>().replyAnswers) { p, t, answers ->
        p.agentReplies(clock.millis(), t, projects.canArchiveAgents, answers)
    }.distinctUntilChanged()
}

/**
 * The kept answer a row's turn ended on: one from before the turn began is an older
 * turn's.
 */
private fun replyText(row: ProjectAgentRow, answers: Map<String, LastAnswer>): String? {
    val answer = answers[row.terminalId ?: return null] ?: return null
    return answer.text.takeIf { answer.at >= (row.since ?: 0) }
}

fun ProjectsStore.canMarkRead(reply: AgentReply): Boolean =
    reply.canMarkRead(canArchiveAgents, state.value.keepFinishedAgents)

fun ProjectsStore.canMarkUnread(reply: AgentReply): Boolean = reply.canMarkUnread(canArchiveAgents)

fun ProjectsStore.markReplyRead(reply: AgentReply) {
    if (canMarkRead(reply)) markAgentSeen(reply.row, reply.project)
}

fun ProjectsStore.markReplyUnread(reply: AgentReply) {
    if (canMarkUnread(reply)) markAgentUnread(reply.row, reply.project)
}

/** Mark every finished reply read at once, one request a project; false when none was. */
fun ProjectsStore.markRepliesRead(replies: List<AgentReply>): Boolean {
    val due = replies.filter(::canMarkRead)
    for ((project, group) in due.groupBy { it.project }) {
        val keys = group.flatMap { it.row.keys }
        settleAgentStatus(project) { it.key in keys && AgentState.of(it.value).isFinished }
        client?.markStatusSeen(project, keys)
    }
    return due.isNotEmpty()
}
