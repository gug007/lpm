package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.replyToReviewThread
import cx.lpm.mobile.core.data.client.requestReviewThreads
import cx.lpm.mobile.core.data.client.resolveReviewThread
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.ReviewThreadWork
import cx.lpm.mobile.core.protocol.ReviewThreadChange
import cx.lpm.mobile.core.protocol.ReviewThreadsReply
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

/**
 * The review comments still open on the pull request, answered and resolved on GitHub
 * from the Review sheet: [GitExtrasStore]'s part.
 */
internal class GitReviewThreads(
    private val session: MacSession,
    private val state: MutableStateFlow<GitExtrasState>
) {
    /** Replies that didn't go through, by thread, to send again. */
    private val drafts = mutableMapOf<String, String>()

    private val client: LpmClient? get() = session.client

    val canAnswer: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.GIT_REVIEW_THREADS_FEATURE) == true

    fun load(project: String, number: Int) {
        if (!canAnswer) return
        client?.requestReviewThreads(project, number)
    }

    /** A Mac that couldn't read them shows none, as the desktop's PR card does. */
    fun apply(reply: ReviewThreadsReply) = state.update { s ->
        val open = reply.open
        s.copy(
            reviewThreads = if (open != null) {
                s.reviewThreads + (reply.project to open)
            } else {
                s.reviewThreads - reply.project
            }
        )
    }

    fun reply(project: String, number: Int, thread: String, body: String) {
        val text = body.trim()
        if (text.isEmpty() || thread in state.value.threadsBusy) return
        start(project, thread, ReviewThreadWork.REPLY)
        drafts[thread] = body
        client?.replyToReviewThread(project, number, thread, text)
    }

    fun resolve(project: String, number: Int, thread: String) {
        if (thread in state.value.threadsBusy) return
        start(project, thread, ReviewThreadWork.RESOLVE)
        client?.resolveReviewThread(project, number, thread)
    }

    private fun start(project: String, thread: String, work: ReviewThreadWork) = state.update {
        it.copy(
            threadErrors = it.threadErrors - project,
            threadsBusy = it.threadsBusy + (thread to work)
        )
    }

    fun draft(thread: String): String = drafts[thread].orEmpty()

    /** A resolved thread comes off at once; either way the list is asked for again. */
    fun apply(change: ReviewThreadChange) {
        val error = change.error
        state.update { s ->
            val open = s.reviewThreads[change.project]
            s.copy(
                threadsBusy = s.threadsBusy - change.thread,
                threadErrors = if (error != null) {
                    s.threadErrors + (change.project to error)
                } else {
                    s.threadErrors
                },
                reviewThreads = if (error == null && change.resolved && open != null) {
                    s.reviewThreads + (
                        change.project to
                            open.copy(threads = open.threads.filter { it.id != change.thread })
                        )
                } else {
                    s.reviewThreads
                }
            )
        }
        if (error != null) return
        if (!change.resolved) drafts.remove(change.thread)
        load(change.project, change.number)
    }

    fun reset() = drafts.clear()
}
