package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.mac.LastAnswer
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.AgentTabsStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.model.Project
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.distinctUntilChangedBy
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/**
 * Replies (iOS `AgentReply.swift`): what each agent tab's finished turn ended on, read
 * or not, from the listed agents and the answers the phone kept. Built once a session
 * for the strip over the projects and Messages, while something reads them.
 */
class AgentRepliesStore(private val session: MacSession) : SessionStore {
    private val store: ProjectsStore get() = session.store()

    private val titles: Flow<Map<String, Map<String, String>>> by lazy {
        session.store<TerminalsStore>().state.map { it.terminalTitles }.distinctUntilChanged()
    }

    private val answers: Flow<Map<String, LastAnswer>>
        get() = session.store<AgentTabsStore>().replyAnswers

    /** This Mac's replies, newest first. */
    val replies: StateFlow<List<AgentReply>> by lazy {
        val listed = store.state.distinctUntilChangedBy { it.projects to it.pendingAgentArchive }
        combine(listed, titles, answers) { state, titles, answers ->
            state.projects.flatMap { state.repliesOf(it, titles[it.name].orEmpty(), answers) }
                .sortedWith(compareByDescending<AgentReply> { it.at }.thenBy { it.id })
        }.stateIn(session.scope, SharingStarted.WhileSubscribed(5_000), emptyList())
    }

    /**
     * The agent of [project]'s [terminal] tab as it is now, done or not, from that project's
     * agents alone.
     */
    fun current(project: String, terminal: String): Flow<AgentReply?> = combine(
        store.state.distinctUntilChangedBy {
            it.project(project) to it.archivingAgentKeys(project)
        },
        titles.map { it[project].orEmpty() }.distinctUntilChanged(),
        answers.map { it[terminal] }.distinctUntilChanged()
    ) { state, titles, answer ->
        state.project(project)
            ?.let { state.agentsOf(it, titles, answer?.let { mapOf(terminal to it) }.orEmpty()) }
            ?.firstOrNull { it.terminal == terminal }
    }.distinctUntilChanged()

    override fun wire(client: LpmClient) = Unit

    override fun reset() = Unit

    /** One per agent tab of [project] whose turn finished; a question waits under it instead. */
    private fun ProjectsState.repliesOf(
        project: Project,
        titles: Map<String, String>,
        answers: Map<String, LastAnswer>
    ): List<AgentReply> = agentsOf(project, titles, answers).filter { it.row.state.isFinished }

    private fun ProjectsState.agentsOf(
        project: Project,
        titles: Map<String, String>,
        answers: Map<String, LastAnswer>
    ): List<AgentReply> =
        listedAgentRows(project, session.env.clock.millis(), titles, store.canArchiveAgents)
            .filter { it.terminalId != null }
            .map { row ->
                // An answer from before the turn began is an older turn's.
                val answer = answers[row.terminalId]?.takeIf { it.at >= (row.since ?: 0) }
                AgentReply(project.name, row, answer?.text, project.label)
            }
}

/** Mark every reply that can be read at once, one request a project. */
fun ProjectsStore.markRepliesRead(replies: List<AgentReply>) {
    for ((project, group) in replies.filter { canMarkAgentSeen(it.row) }.groupBy { it.project }) {
        markAgentsSeen(group.flatMap { it.row.keys }, project)
    }
}
