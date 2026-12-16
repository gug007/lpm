package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.conversation.ConversationList
import cx.lpm.mobile.core.data.conversation.ConversationSeen
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.finishedAgent

/*
 * Reading a session leaves its agent unread here and on the Mac, so it isn't lost to
 * whoever carries on there: only Mark as Read, or the agent's next turn, clears it.
 */

/** What a session says of its finished agent. */
sealed interface SessionReadMark {
    data object Unread : SessionReadMark

    /**
     * Marked since the screen opened. [undo]: the Mac kept the agent, so it can be made
     * unread again.
     */
    data class Read(val undo: Boolean) : SessionReadMark

    companion object {
        /** [agent] is the tab's [finishedAgent], and [archives] whether the Mac lists seen ones. */
        fun of(
            agent: ProjectAgentRow?,
            visit: ConversationSeen.Visit?,
            list: ConversationList,
            archives: Boolean
        ): SessionReadMark? = when {
            agent?.seen == false -> Unread

            visit?.markedRead != null && visit.markedRead == list.items.lastOrNull()?.id ->
                Read(undo = agent != null && canMarkAgentUnread(agent, archives))

            else -> null
        }
    }
}

fun MacSession.markSessionRead(terminal: String, project: String) {
    conversations?.let {
        it.seen.markRead(terminal, at = it.state.value.lists[terminal]?.items?.lastOrNull()?.id)
    }
    store<ProjectsStore>().markTerminalSeen(project, terminal)
}

fun MacSession.markSessionUnread(terminal: String, project: String) {
    val projects = store<ProjectsStore>()
    val agent = projects.state.value.project(project)
        ?.let { finishedAgent(it, terminal, env.clock.millis()) } ?: return
    conversations?.seen?.markRead(terminal, at = null)
    projects.markAgentUnread(agent, project)
}

private val MacSession.conversations: ConversationStore?
    get() = stores.filterIsInstance<ConversationStore>().singleOrNull()
