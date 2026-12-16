package cx.lpm.mobile.feature.git.review

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.git.GitDiffKey
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.terminals.TerminalsState
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.ReviewComment
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.reviewPrompt
import cx.lpm.mobile.core.ui.diff.DiffLine
import cx.lpm.mobile.core.ui.diff.noteSpot
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.feature.git.data.ReviewCommentsState
import cx.lpm.mobile.feature.git.data.ReviewCommentsStore
import java.util.UUID
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map

/** A comment being written: the scope it's kept under, and the diff its line was read from. */
@Immutable
data class ReviewCommentDraft(val comment: ReviewComment, val key: String, val diff: String?)

/** The comments over Commit: how many, and the agents they can go to. */
@Immutable
data class CommentsBar(
    val count: Int,
    val agents: List<TerminalInfo> = emptyList(),
    val target: TerminalInfo? = null
) {
    /** "Claude" while only one tab runs it, else the tab's own name. */
    fun name(tab: TerminalInfo): String =
        if (agents.count { it.cli == tab.cli } == 1) providerMeta(tab.cli).short else tab.label
}

/** What the review shows of the comments, with whether one was ever left. */
@Immutable
data class CommentsView(
    val state: ReviewCommentsState = ReviewCommentsState(),
    val commented: Boolean = false
)

/** Comments on the lines of [project]'s changes, and sending them to one of its agents. */
class ReviewCommenting(
    private val project: String,
    /** The tab the changes were opened from, which the comments go to first. */
    private val from: String?,
    private val store: ReviewCommentsStore?,
    private val git: GitStore?,
    private val terminals: TerminalsStore?,
    private val prefs: AppPreferences
) {
    internal val view: Flow<CommentsView> = combine(
        store?.state ?: flowOf(ReviewCommentsState()),
        prefs.data.map { prefs.bool(PreferenceKeys.GIT_REVIEW_COMMENTED) ?: false }
            .distinctUntilChanged(),
        ::CommentsView
    )

    internal fun bar(state: ReviewCommentsState, t: TerminalsState): CommentsBar? {
        val count = state.all(project).size
        if (count == 0) return null
        // Only tabs whose agent still runs: in a shell the message would run as a command.
        val agents = t.terminals[project].orEmpty()
            .filter { it.cli.isNotEmpty() && it.id !in t.endedTerminals }
        val target = agents.firstOrNull { it.id == state.lastSentTo[project] }
            ?: agents.firstOrNull { it.id == from }
            ?: agents.firstOrNull()
        return CommentsBar(count, agents, target)
    }

    /** A new comment on [line] of [path] as [key]'s scope shows it; null on a hunk's header. */
    fun start(key: String, path: String, line: DiffLine): ReviewCommentDraft? {
        val spot = line.noteSpot ?: return null
        val id = UUID.randomUUID().toString()
        return edit(key, ReviewComment(id, path, spot.side, spot.line, line.text))
    }

    fun edit(key: String, comment: ReviewComment): ReviewCommentDraft = ReviewCommentDraft(
        comment,
        key,
        git?.state?.value?.diffs[GitDiffKey(key, comment.path)]?.diff
    )

    fun save(draft: ReviewCommentDraft, words: String) {
        store?.save(draft.comment.copy(body = words), draft.key, draft.diff)
        prefs.setBool(PreferenceKeys.GIT_REVIEW_COMMENTED, true)
    }

    fun clear() {
        store?.clear(project)
    }

    /** "Copy as Prompt": what Send would send. */
    fun prompt(): String = reviewPrompt(store?.state?.value?.all(project).orEmpty())

    fun send(terminal: TerminalInfo) {
        val prompt = store?.send(project, terminal.id) ?: return
        terminals?.recordHistory(project, terminal.id, terminal.label, prompt)
    }
}
