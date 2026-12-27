package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestIssue
import cx.lpm.mobile.core.data.client.requestIssues
import cx.lpm.mobile.core.data.client.startFromIssue
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequestError
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.IssueStartRequest
import cx.lpm.mobile.core.model.RepoIssueText
import cx.lpm.mobile.core.protocol.IssueStartReply
import cx.lpm.mobile.core.protocol.RepoIssueReply
import cx.lpm.mobile.core.protocol.RepoIssuesReply
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

/** One issue read, or the sentence saying why it can't be. */
sealed interface IssueRead {
    data class Done(val text: RepoIssueText) : IssueRead {
        /** The issue as it goes in the message. */
        val mention: String get() = text.mention
    }

    data class Failed(val error: String) : IssueRead
}

/** The project an agent started on an issue works in, or why it didn't start. */
sealed interface IssueStart {
    data class Started(val project: String) : IssueStart

    data class Failed(val error: String) : IssueStart
}

/**
 * The repository's open issues: for the composer's @ menu, and for the Issues list that
 * starts an agent on one. [GitExtrasStore]'s part.
 */
internal class GitIssues(
    private val session: MacSession,
    private val state: MutableStateFlow<GitExtrasState>
) {
    private val asked = mutableMapOf<String, Long>()
    private val lists = MacRequests<RepoIssuesReply>(READ_TIMEOUT_MS)
    private val reads = MacRequests<RepoIssueReply>(READ_TIMEOUT_MS)
    private val starts = MacRequests<IssueStartReply>(START_TIMEOUT_MS)

    private val client: LpmClient? get() = session.client

    val canRead: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.GIT_ISSUES_FEATURE) == true

    val canStart: Boolean
        get() = canRead &&
            client?.hostFeatures?.contains(LpmClient.START_FROM_ISSUE_FEATURE) == true

    val canBranch: Boolean
        get() = canRead &&
            client?.hostFeatures?.contains(LpmClient.GIT_BRANCH_ISSUE_FEATURE) == true

    /** Asks again at most once a minute; the Mac keeps its own answer for two. */
    fun load(project: String) {
        if (!canRead) return
        val now = session.env.clock.millis()
        val last = asked[project]
        if (last != null && now - last < EVERY_MS) return
        asked[project] = now
        client?.requestIssues(project)
    }

    /**
     * The Issues list, asked for now: it opened, or was pulled down. Returns once the Mac
     * answers; a failure is kept to show where the list would be.
     */
    suspend fun refresh(project: String) {
        if (!canRead) return
        val c = client ?: return
        asked[project] = session.env.clock.millis()
        val reply = lists.ask { c.requestIssues(project, fresh = true, reqId = it) }
        val error = when (reply) {
            is MacAnswer.Reply -> reply.value.error
            is MacAnswer.None -> reply.why.message
        } ?: return
        state.update { it.copy(issueErrors = it.issueErrors + (project to error)) }
    }

    /** A failure just leaves the menu without issues. */
    fun apply(reply: RepoIssuesReply) {
        lists.deliver(reply.reqId, reply)
        val issues = reply.issues ?: return
        state.update {
            it.copy(
                issues = it.issues + (reply.project to issues),
                issueErrors = it.issueErrors - reply.project
            )
        }
    }

    suspend fun read(project: String, number: Int): IssueRead {
        val c = client ?: return IssueRead.Failed(MacRequestError.Disconnected.message)
        return when (val reply = reads.ask { c.requestIssue(project, number, it) }) {
            is MacAnswer.Reply -> reply.value.issue?.let(IssueRead::Done)
                ?: IssueRead.Failed(reply.value.error.orEmpty())

            is MacAnswer.None -> IssueRead.Failed(reply.why.message)
        }
    }

    fun apply(reply: RepoIssueReply) = reads.deliver(reply.reqId, reply)

    /**
     * Starts the agent and answers with the project it works in. A worktree with its
     * dependencies to install can take minutes, so the wait is long.
     */
    suspend fun start(request: IssueStartRequest): IssueStart {
        val c = client ?: return IssueStart.Failed(MacRequestError.Disconnected.message)
        return when (val reply = starts.ask { c.startFromIssue(request, it) }) {
            is MacAnswer.Reply -> reply.value.project?.let(IssueStart::Started)
                ?: IssueStart.Failed(reply.value.error.orEmpty())

            is MacAnswer.None -> IssueStart.Failed(START_UNANSWERED)
        }
    }

    fun apply(reply: IssueStartReply) = starts.deliver(reply.reqId, reply)

    fun failReads() {
        lists.failAll()
        reads.failAll()
        starts.failAll()
    }

    fun reset() {
        asked.clear()
        failReads()
    }

    private companion object {
        const val EVERY_MS = 55_000L
        const val READ_TIMEOUT_MS = 45_000L
        const val START_TIMEOUT_MS = 600_000L
        const val START_UNANSWERED = "Your Mac didn't say whether the agent started. " +
            "Check your projects for it before you start it again."
    }
}
