package cx.lpm.mobile.feature.git.data

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.git.GitDiffKey
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.git.PrNotePlacing
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.model.ReviewComment
import cx.lpm.mobile.core.model.reviewPrompt
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

@Immutable
data class ReviewCommentsState(
    val byKey: Map<String, List<ReviewComment>> = emptyMap(),
    /** The tab each project's comments last went to, which the next ones start on. */
    val lastSentTo: Map<String, String> = emptyMap()
) {
    /** Every comment on the project's changes, in either scope. */
    fun all(project: String): List<ReviewComment> =
        scopeKeys(project).flatMap { byKey[it].orEmpty() }
}

/**
 * Comments on a project's changes waiting to go to an agent as one message (iOS
 * `ReviewCommentsStore`). Kept by the key a scope's diffs are kept under (the project, or
 * its branch), so a line number always means the file that scope shows. A sent comment
 * stays until the terminal's screen took the message.
 */
class ReviewCommentsStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(ReviewCommentsState())
    val state: StateFlow<ReviewCommentsState> = mutable.asStateFlow()

    // The diff each commented file's line numbers are of.
    private val written = mutableMapOf<GitDiffKey, String>()

    // What's on its way to each terminal, by project, until its screen takes it.
    private val sending = mutableMapOf<String, Pair<String, List<ReviewComment>>>()
    private var diffWatch: Job? = null

    private val git: GitStore get() = session.store()
    private val terminals: TerminalsStore get() = session.store()

    override fun wire(client: LpmClient) {
        if (diffWatch != null) return
        diffWatch = session.scope.launch {
            git.state.map { it.diffs }.distinctUntilChanged().collect(::follow)
        }
    }

    override fun reset() {
        diffWatch?.cancel()
        diffWatch = null
        written.clear()
        sending.clear()
        mutable.value = ReviewCommentsState()
    }

    /**
     * Keeps [comment], written on [diff], or takes it away when its words are empty. The
     * file may have changed while it was typed.
     */
    fun save(comment: ReviewComment, key: String, diff: String?) {
        val body = comment.body.trim()
        val list = mutable.value.byKey[key].orEmpty()
        val next = when {
            list.any { it.id == comment.id } -> list.mapNotNull {
                if (it.id != comment.id) it else it.copy(body = body).takeIf { body.isNotEmpty() }
            }

            body.isEmpty() -> list

            else -> {
                val file = GitDiffKey(key, comment.path)
                val now = git.state.value.diffs[file]?.diff
                now?.let { written[file] = it }
                val new = comment.copy(body = body)
                list + if (diff != null && now != null) new.follow(diff, now) else new
            }
        }
        set(key, next)
    }

    fun clear(project: String) = scopeKeys(project).forEach { set(it, emptyList()) }

    /** Files' diffs changed: comments stay on the code they're about. */
    private fun follow(diffs: Map<GitDiffKey, GitDiffResult>) {
        for ((key, list) in mutable.value.byKey) {
            val moved = list.groupBy { it.path }.flatMap { (path, comments) ->
                val file = GitDiffKey(key, path)
                val now = diffs[file]?.takeUnless { it.binary }?.diff
                val was = written[file]
                if (now != null) written[file] = now
                if (was == null || now == null || was == now) {
                    comments
                } else {
                    comments.map { it.follow(was, now) }
                }
            }
            if (moved.toSet() != list.toSet()) set(key, moved)
        }
    }

    private fun ReviewComment.follow(old: String, new: String) =
        copy(line = line?.let { PrNotePlacing.line(it, side, old, new) })

    /** The project's comments as one message for [terminal], whose screen submits it. */
    fun send(project: String, terminal: String): String? {
        val list = mutable.value.all(project)
        if (list.isEmpty()) return null
        // Sent again to another tab before the first one's screen came up: only the last goes.
        sending.filter { (other, sent) -> sent.first == project && other != terminal }.keys
            .forEach {
                terminals.unqueuePrompt(it)
                sending -= it
            }
        sending[terminal] = project to list
        mutable.update { it.copy(lastSentTo = it.lastSentTo + (project to terminal)) }
        val prompt = reviewPrompt(list)
        terminals.queuePrompt(terminal, prompt) { delivered(terminal) }
        return prompt
    }

    /** The screen took the message: what went in it goes, and a comment changed since stays. */
    private fun delivered(terminal: String) {
        val (project, sent) = sending.remove(terminal) ?: return
        scopeKeys(project).forEach { key ->
            set(key, mutable.value.byKey[key].orEmpty().filterNot { it in sent })
        }
    }

    private fun set(key: String, list: List<ReviewComment>) = mutable.update {
        it.copy(byKey = if (list.isEmpty()) it.byKey - key else it.byKey + (key to list))
    }
}

private fun scopeKeys(project: String) = listOf(project, GitExtrasStore.branchKey(project))
